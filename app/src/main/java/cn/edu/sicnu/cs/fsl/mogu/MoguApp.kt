package cn.edu.sicnu.cs.fsl.mogu

import android.app.Application
import android.util.Log
import androidx.appcompat.app.AppCompatDelegate
import cn.edu.sicnu.cs.fsl.mogu.data.local.seed.SeedImporter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking

class MoguApp : Application() {
    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onCreate() {
        super.onCreate()
        // 跟随系统深色模式。原先是硬编码 MODE_NIGHT_NO，
        // 导致 values-night 里的配色永远不会被加载（暗色一直是坏的）。
        AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM)
        ServiceLocator.init(this)
        // 先用内置种子保证离线可用，再在后台从服务器同步最新图鉴。
        runCatching {
            runBlocking { SeedImporter.seedIfNeeded(this@MoguApp, ServiceLocator.db) }
        }.onFailure {
            Log.e("MoguApp", "种子数据导入失败", it)
        }
        appScope.launch {
            runCatching { ServiceLocator.mushroomRepository.syncFromServer() }
                .onFailure { Log.w("MoguApp", "服务器图鉴同步失败，继续使用本地缓存", it) }
        }
    }
}
