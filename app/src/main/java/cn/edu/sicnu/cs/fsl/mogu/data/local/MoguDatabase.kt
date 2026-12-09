package cn.edu.sicnu.cs.fsl.mogu.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import cn.edu.sicnu.cs.fsl.mogu.data.local.dao.CategoryDao
import cn.edu.sicnu.cs.fsl.mogu.data.local.dao.FeedbackDao
import cn.edu.sicnu.cs.fsl.mogu.data.local.dao.IdentifyRecordDao
import cn.edu.sicnu.cs.fsl.mogu.data.local.dao.MushroomDao
import cn.edu.sicnu.cs.fsl.mogu.data.local.dao.MushroomRegionDao
import cn.edu.sicnu.cs.fsl.mogu.data.local.dao.RegionDao
import cn.edu.sicnu.cs.fsl.mogu.data.local.dao.SearchHistoryDao
import cn.edu.sicnu.cs.fsl.mogu.data.local.dao.UserDao
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.CategoryEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.FeedbackEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.IdentifyRecordEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.MushroomEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.MushroomRegionEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.RegionEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.SearchHistoryEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.UserEntity

@Database(
    entities = [
        UserEntity::class,
        CategoryEntity::class,
        MushroomEntity::class,
        MushroomRegionEntity::class,
        RegionEntity::class,
        IdentifyRecordEntity::class,
        FeedbackEntity::class,
        SearchHistoryEntity::class,
    ],
    version = 2,
    exportSchema = true,
)
abstract class MoguDatabase : RoomDatabase() {
    abstract fun userDao(): UserDao
    abstract fun categoryDao(): CategoryDao
    abstract fun mushroomDao(): MushroomDao
    abstract fun mushroomRegionDao(): MushroomRegionDao
    abstract fun regionDao(): RegionDao
    abstract fun identifyRecordDao(): IdentifyRecordDao
    abstract fun feedbackDao(): FeedbackDao
    abstract fun searchHistoryDao(): SearchHistoryDao

    companion object {
        /** v2 增加服务端记录 ID，保留本地识别记录不被清空。 */
        private val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE identify_record ADD COLUMN remoteId INTEGER")
                db.execSQL(
                    "CREATE UNIQUE INDEX IF NOT EXISTS " +
                        "`index_identify_record_remoteId` ON `identify_record` (`remoteId`)",
                )
            }
        }

        @Volatile
        private var instance: MoguDatabase? = null

        fun get(context: Context): MoguDatabase =
            instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    MoguDatabase::class.java,
                    "mogu.db",
                )
                    .addMigrations(MIGRATION_1_2)
                    .fallbackToDestructiveMigration()
                    .build()
                    .also { instance = it }
            }
    }
}
