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
        // 【深色模式开关】
        // 这一行决定 App 跟不跟随系统的深色设置。
        // 原来写的是 MODE_NIGHT_NO（强制浅色），所以不管手机怎么设置，
        // values-night 里的夜间配色永远不会被加载，App 一直是浅色。
        // 改成 FOLLOW_SYSTEM 后：系统切深色 → App 自动加载 values-night 的资源。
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
