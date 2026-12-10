package cn.edu.sicnu.cs.fsl.mogu.ui.favorites

import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.isVisible
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import cn.edu.sicnu.cs.fsl.mogu.R
import cn.edu.sicnu.cs.fsl.mogu.ServiceLocator
import cn.edu.sicnu.cs.fsl.mogu.databinding.ActivityFavoritesBinding
import cn.edu.sicnu.cs.fsl.mogu.ui.records.RecordAdapter
import cn.edu.sicnu.cs.fsl.mogu.ui.records.RecordDetailActivity
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.launch

/** 「我的 → 收藏」：只展示当前用户已收藏的识别记录。 */
class FavoritesActivity : AppCompatActivity() {
    private lateinit var binding: ActivityFavoritesBinding

    private val adapter = RecordAdapter(
        onClick = { record ->
            startActivity(
                Intent(this, RecordDetailActivity::class.java)
                    .putExtra(RecordDetailActivity.EXTRA_RECORD_ID, record.recordId),
            )
        },
        onFavorite = { record ->
            lifecycleScope.launch {
                val nowFavorite = ServiceLocator.recordRepository
                    .toggleFavorite(record.recordId, ServiceLocator.session.userId)
                if (!nowFavorite) {
                    Toast.makeText(
                        this@FavoritesActivity,
                        R.string.favorites_removed,
                        Toast.LENGTH_SHORT,
                    ).show()
                }
            }
        },
    )

    @OptIn(ExperimentalCoroutinesApi::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityFavoritesBinding.inflate(layoutInflater)
        setContentView(binding.root)
        binding.tvBack.setOnClickListener { finish() }
        binding.rvFavorites.layoutManager = LinearLayoutManager(this)
        binding.rvFavorites.adapter = adapter

        if (!ServiceLocator.session.isLoggedIn) {
            Toast.makeText(this, R.string.guest_records_title, Toast.LENGTH_SHORT).show()
            finish()
            return
        }

        lifecycleScope.launch {
            // 先从服务端同步记录，断网时继续展示本地缓存。
            ServiceLocator.recordRepository.syncFromServer(ServiceLocator.session.userId)
        }

        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                ServiceLocator.session.userIdFlow
                    .flatMapLatest { userId ->
                        ServiceLocator.recordRepository.observeFavorites(userId)
                    }
                    .collect { items ->
                        adapter.submitList(items)
                        binding.tvEmpty.isVisible = items.isEmpty()
                    }
            }
        }
    }
}
