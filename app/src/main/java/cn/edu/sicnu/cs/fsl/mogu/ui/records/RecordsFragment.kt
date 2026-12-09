package cn.edu.sicnu.cs.fsl.mogu.ui.records

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.isVisible
import androidx.core.widget.doAfterTextChanged
import androidx.fragment.app.Fragment
import androidx.fragment.app.viewModels
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import cn.edu.sicnu.cs.fsl.mogu.R
import cn.edu.sicnu.cs.fsl.mogu.ServiceLocator
import cn.edu.sicnu.cs.fsl.mogu.databinding.FragmentRecordsBinding
import cn.edu.sicnu.cs.fsl.mogu.ui.auth.LoginActivity
import kotlinx.coroutines.launch

class RecordsFragment : Fragment() {
    private var _binding: FragmentRecordsBinding? = null
    private val binding get() = requireNotNull(_binding)
    private val viewModel: RecordsViewModel by viewModels()
    private val adapter = RecordAdapter(
        onClick = { record ->
            startActivity(
                Intent(requireContext(), RecordDetailActivity::class.java)
                    .putExtra(RecordDetailActivity.EXTRA_RECORD_ID, record.recordId),
            )
        },
        onFavorite = { record -> viewModel.toggleFavorite(record.recordId) },
    )

    private val loginLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            // SessionManager 的 Flow 会自动刷新列表和游客态。
        }
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?,
    ): View {
        _binding = FragmentRecordsBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        binding.rvRecords.layoutManager = LinearLayoutManager(requireContext())
        binding.rvRecords.adapter = adapter
        binding.btnGuestRecordsLogin.setOnClickListener {
            loginLauncher.launch(Intent(requireContext(), LoginActivity::class.java))
        }
        binding.btnRefresh.setOnClickListener {
            val userId = ServiceLocator.session.userId
            if (userId <= 0) return@setOnClickListener
            viewLifecycleOwner.lifecycleScope.launch {
                val success = ServiceLocator.recordRepository.syncFromServer(userId)
                Toast.makeText(
                    requireContext(),
                    if (success) R.string.records_sync_success else R.string.records_sync_failed,
                    Toast.LENGTH_SHORT,
                ).show()
            }
        }

        binding.etSearch.doAfterTextChanged { text ->
            viewModel.setKeyword(text?.toString().orEmpty())
        }
        binding.chipGroup.setOnCheckedStateChangeListener { _, checkedIds ->
            when (checkedIds.firstOrNull()) {
                R.id.chipFavorite -> viewModel.setFilter(onlyFavorite = true)
                R.id.chipEdible -> viewModel.setFilter(edibleType = 1)
                R.id.chipToxic -> viewModel.setFilter(edibleType = 2)
                else -> viewModel.setFilter()
            }
        }

        viewLifecycleOwner.lifecycleScope.launch {
            viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
                ServiceLocator.session.isLoggedInFlow.collect { loggedIn ->
                    binding.guestPrompt.isVisible = !loggedIn
                    binding.rvRecords.isVisible = loggedIn
                    binding.filterBar.isVisible = loggedIn
                    binding.btnRefresh.isVisible = loggedIn
                    if (!loggedIn) {
                        adapter.submitList(emptyList())
                        binding.tvEmpty.isVisible = false
                    }
                }
            }
        }

        viewLifecycleOwner.lifecycleScope.launch {
            viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
                viewModel.records.collect { items ->
                    adapter.submitList(items)
                    val filtered = !viewModel.filter.value.isDefault
                    binding.tvEmptyTitle.setText(
                        if (filtered) R.string.records_empty_filtered
                        else R.string.records_empty_title,
                    )
                    binding.tvEmptyDesc.setText(
                        if (filtered) R.string.records_empty_filtered_desc
                        else R.string.records_empty_desc,
                    )
                    binding.tvEmpty.isVisible =
                        ServiceLocator.session.isLoggedIn && items.isEmpty()
                }
            }
        }
    }

    override fun onDestroyView() {
        binding.rvRecords.adapter = null
        _binding = null
        super.onDestroyView()
    }
}
