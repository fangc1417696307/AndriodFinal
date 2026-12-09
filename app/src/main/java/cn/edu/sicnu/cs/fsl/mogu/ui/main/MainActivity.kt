package cn.edu.sicnu.cs.fsl.mogu.ui.main

import android.os.Bundle
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.updatePadding
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.fragment.app.commit
import cn.edu.sicnu.cs.fsl.mogu.R
import cn.edu.sicnu.cs.fsl.mogu.ServiceLocator
import cn.edu.sicnu.cs.fsl.mogu.databinding.ActivityMainBinding
import cn.edu.sicnu.cs.fsl.mogu.ui.identify.IdentifyFragment
import cn.edu.sicnu.cs.fsl.mogu.ui.local.LocalFragment
import cn.edu.sicnu.cs.fsl.mogu.ui.profile.ProfileFragment
import cn.edu.sicnu.cs.fsl.mogu.ui.records.RecordsFragment
import cn.edu.sicnu.cs.fsl.mogu.ui.wiki.WikiFragment

class MainActivity : AppCompatActivity() {
    private lateinit var binding: ActivityMainBinding
    private var currentTag: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        // 必须在 super.onCreate() 之前调用：库会在此切回 postSplashScreenTheme，
        // 并在首帧绘制完成后移除闪屏。这里不加 setKeepOnScreenCondition，
        // 首页数据走 Room 本地缓存，首帧即可用，强行等待只会让启动看起来更慢。
        installSplashScreen()
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        // targetSdk 37 在 Android 15+ 会强制 edge-to-edge，内容直接画到状态栏和手势条下面。
        // 这里把系统栏尺寸转成内边距：正文让出状态栏，底部导航让出手势条，
        // 导航栏自身的背景仍会铺满到底，不会露出下面一条空隙。
        ViewCompat.setOnApplyWindowInsetsListener(binding.root) { _, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
            )
            binding.fragmentContainer.updatePadding(
                left = bars.left,
                top = bars.top,
                right = bars.right,
            )
            binding.bottomNav.updatePadding(
                left = bars.left,
                right = bars.right,
                bottom = bars.bottom,
            )
            insets
        }

        binding.bottomNav.setOnItemSelectedListener { item ->
            showTab(item.itemId)
            true
        }
        if (savedInstanceState == null) {
            // 游客先看图鉴；已登录用户直接进入识别。
            binding.bottomNav.selectedItemId = defaultTabId
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (binding.bottomNav.selectedItemId != defaultTabId) {
                    binding.bottomNav.selectedItemId = defaultTabId
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })
    }

    private val defaultTabId: Int
        get() = if (ServiceLocator.session.isLoggedIn) R.id.nav_identify else R.id.nav_wiki

    private fun showTab(itemId: Int) {
        val (tag, factory) = when (itemId) {
            R.id.nav_wiki -> "wiki" to { WikiFragment() }
            R.id.nav_local -> "local" to { LocalFragment() }
            R.id.nav_records -> "records" to { RecordsFragment() }
            R.id.nav_profile -> "profile" to { ProfileFragment() }
            else -> "identify" to { IdentifyFragment() }
        }
        if (tag == currentTag) return
        currentTag = tag
        supportFragmentManager.commit {
            setReorderingAllowed(true)
            replace(R.id.fragmentContainer, factory(), tag)
        }
    }
}
