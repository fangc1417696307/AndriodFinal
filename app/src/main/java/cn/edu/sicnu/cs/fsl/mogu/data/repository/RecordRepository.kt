package cn.edu.sicnu.cs.fsl.mogu.data.repository

import cn.edu.sicnu.cs.fsl.mogu.data.local.dao.IdentifyRecordDao
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.IdentifyRecordEntity
import cn.edu.sicnu.cs.fsl.mogu.data.remote.MoguApi
import cn.edu.sicnu.cs.fsl.mogu.data.remote.MoguClient
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.FavoriteRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.toEntity
import cn.edu.sicnu.cs.fsl.mogu.util.AppSettings
import cn.edu.sicnu.cs.fsl.mogu.util.BitmapUtil
import cn.edu.sicnu.cs.fsl.mogu.util.SessionManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File

/**
 * 识别记录：服务端是权威数据源，Room 作为本地缓存。
 * 收藏/删除在线时同步到服务端，断网时先改本地，等下次同步覆盖。
 */
class RecordRepository(
    private val recordDao: IdentifyRecordDao,
    private val settings: AppSettings,
    private val session: SessionManager,
) {
    fun observeRecords(userId: Long): Flow<List<IdentifyRecordEntity>> =
        recordDao.observeByUser(userId)

    fun observeFiltered(
        userId: Long,
        onlyFavorite: Boolean,
        edibleType: Int,
        keyword: String,
    ): Flow<List<IdentifyRecordEntity>> = recordDao.observeFiltered(
        userId = userId,
        favorite = if (onlyFavorite) 1 else -1,
        edibleType = edibleType,
        keyword = keyword.trim(),
    )

    fun observeFavorites(userId: Long): Flow<List<IdentifyRecordEntity>> =
        recordDao.observeFavorites(userId)

    suspend fun getRecord(recordId: Long, userId: Long): IdentifyRecordEntity? =
        recordDao.getByIdForUser(recordId, userId)

    /** 拉取当前账号在服务端的全部记录并写入本地缓存。 */
    suspend fun syncFromServer(userId: Long): Boolean = withContext(Dispatchers.IO) {
        val token = session.token
        if (userId <= 0 || token.isNullOrBlank()) return@withContext false
        val authorization = "Bearer $token"
        val api = MoguClient.api(settings.serverUrl)
        // 先把升级前只在本机的旧记录上传，再拉取服务端记录。
        runCatching { uploadUnsynced(userId, authorization, api) }
        return@withContext try {
            var page = 1
            do {
                val response = api.records(authorization, page, PAGE_SIZE)
                response.items.forEach { dto ->
                    val existing = recordDao.getByRemoteId(dto.recordId)
                    val entity = dto.toEntity(userId, existing?.recordId ?: 0)
                    if (existing == null) {
                        recordDao.insert(entity)
                    } else {
                        recordDao.update(entity)
                    }
                }
                if (response.items.isEmpty() || page * PAGE_SIZE >= response.total) break
                page++
            } while (page <= MAX_PAGES)
            true
        } catch (_: Exception) {
            false
        }
    }

    suspend fun toggleFavorite(recordId: Long, userId: Long): Boolean {
        val record = recordDao.getByIdForUser(recordId, userId) ?: return false
        val next = if (record.favorite == 1) 0 else 1
        val token = session.token
        if (record.remoteId != null && !token.isNullOrBlank()) {
            runCatching {
                MoguClient.api(settings.serverUrl)
                    .favorite("Bearer $token", record.remoteId, FavoriteRequest(next))
            }
        }
        recordDao.updateFavorite(recordId, userId, next)
        return next == 1
    }

    suspend fun delete(recordId: Long, userId: Long) {
        val record = recordDao.getByIdForUser(recordId, userId) ?: return
        val remoteId = record.remoteId
        if (remoteId != null) {
            val token = session.token
            check(!token.isNullOrBlank()) { "当前离线登录，联网后才能删除云端记录" }
            // 服务端删除失败时不删本地，避免下次同步又被拉回来
            MoguClient.api(settings.serverUrl).deleteRecord("Bearer $token", remoteId)
        }
        recordDao.delete(recordId, userId)
    }

    /** 旧记录逐条上传；失败的下次同步继续重试。 */
    private suspend fun uploadUnsynced(
        userId: Long,
        authorization: String,
        api: MoguApi,
    ) {
        val pending = recordDao.getUnsynced(userId)
        for (record in pending) {
            runCatching {
                val fields = mutableMapOf(
                    "predictedName" to record.predictedName.toPlainBody(),
                    "edibleType" to record.edibleType.toString().toPlainBody(),
                    "confidence" to record.confidence.toString().toPlainBody(),
                    "top3" to record.top3Json.toPlainBody(),
                    "favorite" to record.favorite.toString().toPlainBody(),
                    "identifyTime" to record.identifyTime.toString().toPlainBody(),
                    "source" to record.source.toPlainBody(),
                )
                record.mushroomId?.let { fields["mushroomId"] = it.toString().toPlainBody() }
                val response = api.importRecord(
                    authorization = authorization,
                    fields = fields,
                    file = buildImagePart(record.imagePath),
                )
                val imported = response.record
                recordDao.update(
                    record.copy(
                        remoteId = imported.recordId,
                        imagePath = imported.imageUrl ?: record.imagePath,
                    ),
                )
            }
        }
    }

    private fun buildImagePart(path: String?): MultipartBody.Part? {
        if (path.isNullOrBlank()) return null
        // 已经是服务端 URL 的无需再次上传
        if (path.startsWith("http://") || path.startsWith("https://") ||
            path.startsWith("/uploads/")
        ) {
            return null
        }
        val file = File(path)
        if (!file.exists()) return null
        val bytes = runCatching { BitmapUtil.compressForUpload(file) }.getOrNull()
            ?: runCatching { file.readBytes() }.getOrNull()
            ?: return null
        if (bytes.size > MAX_IMAGE_BYTES) return null
        return MultipartBody.Part.createFormData(
            "file",
            "record.jpg",
            bytes.toRequestBody("image/jpeg".toMediaType()),
        )
    }

    private fun String.toPlainBody(): RequestBody =
        toRequestBody("text/plain".toMediaType())

    private companion object {
        const val PAGE_SIZE = 100
        const val MAX_PAGES = 20
        const val MAX_IMAGE_BYTES = 5 * 1024 * 1024
    }
}
