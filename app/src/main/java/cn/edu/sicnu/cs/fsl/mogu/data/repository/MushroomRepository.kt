package cn.edu.sicnu.cs.fsl.mogu.data.repository

import androidx.room.withTransaction
import cn.edu.sicnu.cs.fsl.mogu.data.local.MoguDatabase
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.CategoryEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.MushroomEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.MushroomRegionEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.RegionEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.SearchHistoryEntity
import cn.edu.sicnu.cs.fsl.mogu.data.remote.MoguClient
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.toEntity
import cn.edu.sicnu.cs.fsl.mogu.util.AppSettings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * 图鉴数据以服务器为准，Room 作为本地缓存：
 * 同步时先清空本地图鉴，再整体写入服务器返回的数据。
 */
class MushroomRepository(
    private val db: MoguDatabase,
    private val settings: AppSettings,
) {
    private val mushroomDao = db.mushroomDao()
    private val categoryDao = db.categoryDao()
    private val regionDao = db.regionDao()
    private val mushroomRegionDao = db.mushroomRegionDao()
    private val searchHistoryDao = db.searchHistoryDao()

    private val reportScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    fun observeMushrooms(keyword: String, edibleType: Int): Flow<List<MushroomEntity>> =
        mushroomDao.observeFiltered(keyword.trim(), edibleType)

    /**
     * 从后端拉取全量图鉴、分类、地区并覆盖本地缓存。
     * 失败时抛出异常，调用方决定是否提示；本地数据保持不变。
     */
    suspend fun syncFromServer(): Boolean = withContext(Dispatchers.IO) {
        val response = MoguClient.api(settings.serverUrl).sync()
        db.withTransaction {
            mushroomRegionDao.deleteAll()
            mushroomDao.deleteAll()
            categoryDao.deleteAll()
            regionDao.deleteAll()

            mushroomDao.insertAll(response.mushrooms.map { it.toEntity() })
            categoryDao.insertAll(response.categories.map { it.toEntity() })
            regionDao.insertAll(response.regions.map { it.toEntity() })
            mushroomRegionDao.insertAll(
                response.mushroomRegions.map {
                    MushroomRegionEntity(
                        mushroomId = it.mushroomId,
                        regionCode = it.regionCode,
                    )
                },
            )
        }
        true
    }

    suspend fun getById(id: Int): MushroomEntity? {
        mushroomDao.increaseViewCount(id)
        // 浏览量回写服务器，失败不影响详情展示。
        reportScope.launch {
            runCatching { MoguClient.api(settings.serverUrl).increaseView(id) }
        }
        return mushroomDao.getById(id)
    }

    /** 只读缓存，不增加浏览量（用于识别记录详情等非图鉴入口）。 */
    suspend fun getCachedById(id: Int): MushroomEntity? = mushroomDao.getById(id)

    suspend fun getRelated(categoryCode: String, excludeId: Int): List<MushroomEntity> =
        mushroomDao.getRelated(categoryCode, excludeId)

    suspend fun getCategories(): List<CategoryEntity> = categoryDao.getAll()

    suspend fun getRegions(): List<RegionEntity> = regionDao.getAll()

    suspend fun getLocalMushrooms(region: RegionEntity, edibleType: Int): List<MushroomEntity> =
        mushroomDao.getByRegions(listOf(region.macro, "NATIONAL"), edibleType)

    suspend fun saveSearch(keyword: String) {
        val text = keyword.trim()
        if (text.isNotEmpty()) {
            searchHistoryDao.insert(SearchHistoryEntity(keyword = text))
        }
    }

    fun observeSearchHistory(): Flow<List<SearchHistoryEntity>> =
        searchHistoryDao.observeRecent()
}
