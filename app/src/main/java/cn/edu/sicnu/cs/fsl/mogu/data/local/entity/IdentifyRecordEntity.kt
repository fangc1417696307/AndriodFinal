package cn.edu.sicnu.cs.fsl.mogu.data.local.entity

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "identify_record",
    indices = [
        Index(value = ["userId", "identifyTime"]),
        Index(value = ["remoteId"], unique = true),
    ],
)
data class IdentifyRecordEntity(
    @PrimaryKey(autoGenerate = true) val recordId: Long = 0,
    /** 服务端记录 ID；本地旧记录或离线记录为 null。 */
    val remoteId: Long? = null,
    val userId: Long,
    /** 本地图片绝对路径；可能是 filesDir/identify 下的文件 */
    val imagePath: String? = null,
    val predictedName: String,
    val mushroomId: Int? = null,
    val edibleType: Int = 3,
    val confidence: Double = 0.0,
    /** Top3 候选 JSON */
    val top3Json: String = "[]",
    val favorite: Int = 0,
    val reviewStatus: Int = 0,
    val reviewRemark: String? = null,
    val identifyTime: Long = System.currentTimeMillis(),
    /** deepseek / mock */
    val source: String = "mock",
)
