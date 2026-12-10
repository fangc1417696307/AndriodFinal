package cn.edu.sicnu.cs.fsl.mogu.data.repository

import cn.edu.sicnu.cs.fsl.mogu.data.local.MoguDatabase
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.IdentifyRecordEntity
import cn.edu.sicnu.cs.fsl.mogu.data.model.IdentifyResult
import cn.edu.sicnu.cs.fsl.mogu.data.model.TopPrediction
import cn.edu.sicnu.cs.fsl.mogu.data.remote.MoguClient
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.toEntity
import cn.edu.sicnu.cs.fsl.mogu.util.AppSettings
import cn.edu.sicnu.cs.fsl.mogu.util.BitmapUtil
import cn.edu.sicnu.cs.fsl.mogu.util.SessionManager
import com.google.gson.Gson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File

/**
 * 识别业务：图片上传到自家后端，由服务端调用 DeepSeek 并落库识别记录。
 * 手机端不再保存 DeepSeek API Key；离线登录时无法识别。
 */
class IdentifyRepository(
    private val db: MoguDatabase,
    private val settings: AppSettings,
    private val session: SessionManager,
) {
    private val gson = Gson()

    suspend fun identify(file: File, userId: Long): IdentifyResult = withContext(Dispatchers.IO) {
        val token = session.token
        check(!token.isNullOrBlank()) { "当前离线登录，联网并重新登录后才能识别" }

        val bytes = BitmapUtil.compressForUpload(file)
        val part = MultipartBody.Part.createFormData(
            "file",
            "identify.jpg",
            bytes.toRequestBody("image/jpeg".toMediaType()),
        )
        val response = MoguClient.api(settings.serverUrl)
            .identify("Bearer $token", part)

        val record = response.record
        val localId = saveRecord(record.toEntity(userId))
        IdentifyResult(
            recordId = localId,
            predictedName = record.predictedName,
            mushroomId = record.mushroomId,
            edibleType = record.edibleType,
            confidence = record.confidence,
            top3 = parseTop3(record.top3),
            source = record.source,
            fallbackReason = response.warning,
        )
    }

    /** 服务端记录 ID 已是权威值；本地只做缓存，按 remoteId 去重。 */
    private suspend fun saveRecord(entity: IdentifyRecordEntity): Long {
        val dao = db.identifyRecordDao()
        val remoteId = entity.remoteId
        val existing = if (remoteId != null) dao.getByRemoteId(remoteId) else null
        return if (existing != null) {
            dao.update(entity.copy(recordId = existing.recordId))
            existing.recordId
        } else {
            dao.insert(entity)
        }
    }

    private fun parseTop3(json: String): List<TopPrediction> =
        runCatching {
            gson.fromJson(json, Array<TopPrediction>::class.java).toList()
        }.getOrDefault(emptyList())
}
