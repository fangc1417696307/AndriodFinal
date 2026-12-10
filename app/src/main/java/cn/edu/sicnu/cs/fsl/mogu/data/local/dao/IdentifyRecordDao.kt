package cn.edu.sicnu.cs.fsl.mogu.data.local.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.Query
import androidx.room.Update
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.IdentifyRecordEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface IdentifyRecordDao {
    @Query("SELECT * FROM identify_record WHERE userId = :userId ORDER BY identifyTime DESC")
    fun observeByUser(userId: Long): Flow<List<IdentifyRecordEntity>>

    /** favorite/edibleType 传 -1 表示不筛选；keyword 为空表示不搜索。 */
    @Query(
        """
        SELECT * FROM identify_record
        WHERE userId = :userId
          AND (:favorite = -1 OR favorite = :favorite)
          AND (:edibleType = -1 OR edibleType = :edibleType)
          AND (:keyword = '' OR predictedName LIKE '%' || :keyword || '%')
        ORDER BY identifyTime DESC
        """,
    )
    fun observeFiltered(
        userId: Long,
        favorite: Int,
        edibleType: Int,
        keyword: String,
    ): Flow<List<IdentifyRecordEntity>>

    @Query(
        """
        SELECT * FROM identify_record
        WHERE userId = :userId AND favorite = 1
        ORDER BY identifyTime DESC
        """
    )
    fun observeFavorites(userId: Long): Flow<List<IdentifyRecordEntity>>

    @Query("SELECT * FROM identify_record WHERE recordId = :recordId AND userId = :userId LIMIT 1")
    suspend fun getByIdForUser(recordId: Long, userId: Long): IdentifyRecordEntity?

    @Query("SELECT * FROM identify_record WHERE recordId = :recordId LIMIT 1")
    suspend fun getById(recordId: Long): IdentifyRecordEntity?

    @Query("SELECT * FROM identify_record WHERE remoteId = :remoteId LIMIT 1")
    suspend fun getByRemoteId(remoteId: Long): IdentifyRecordEntity?

    /** 升级前只存在本机、尚未上传服务端的记录。 */
    @Query(
        "SELECT * FROM identify_record WHERE userId = :userId AND remoteId IS NULL " +
            "ORDER BY identifyTime ASC",
    )
    suspend fun getUnsynced(userId: Long): List<IdentifyRecordEntity>

    @Insert
    suspend fun insert(record: IdentifyRecordEntity): Long

    @Update
    suspend fun update(record: IdentifyRecordEntity)

    @Query("UPDATE identify_record SET favorite = :favorite WHERE recordId = :recordId AND userId = :userId")
    suspend fun updateFavorite(recordId: Long, userId: Long, favorite: Int)

    @Query("DELETE FROM identify_record WHERE recordId = :recordId AND userId = :userId")
    suspend fun delete(recordId: Long, userId: Long)

    @Query("SELECT COUNT(*) FROM identify_record WHERE userId = :userId")
    suspend fun countByUser(userId: Long): Int
}
