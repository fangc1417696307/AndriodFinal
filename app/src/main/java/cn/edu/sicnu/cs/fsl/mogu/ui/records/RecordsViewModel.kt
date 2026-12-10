package cn.edu.sicnu.cs.fsl.mogu.ui.records

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cn.edu.sicnu.cs.fsl.mogu.ServiceLocator
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.IdentifyRecordEntity
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class RecordsFilter(
    val onlyFavorite: Boolean = false,
    /** -1 全部，1 可食，2 有毒 */
    val edibleType: Int = -1,
    val keyword: String = "",
) {
    val isDefault: Boolean get() = !onlyFavorite && edibleType == -1 && keyword.isBlank()
}

@OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
class RecordsViewModel : ViewModel() {
    private val _filter = MutableStateFlow(RecordsFilter())
    val filter = _filter.asStateFlow()

    init {
        // 登录态变化时从服务端同步记录；失败则继续用本地缓存。
        viewModelScope.launch {
            ServiceLocator.session.userIdFlow.collect { userId ->
                if (userId > 0) {
                    ServiceLocator.recordRepository.syncFromServer(userId)
                }
            }
        }
    }

    val records = combine(ServiceLocator.session.userIdFlow, _filter) { userId, current ->
        userId to current
    }.flatMapLatest { (userId, current) ->
        ServiceLocator.recordRepository.observeFiltered(
            userId = userId,
            onlyFavorite = current.onlyFavorite,
            edibleType = current.edibleType,
            keyword = current.keyword,
        )
    }.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5_000),
        emptyList<IdentifyRecordEntity>(),
    )

    fun setKeyword(keyword: String) {
        _filter.update { it.copy(keyword = keyword) }
    }

    fun setFilter(onlyFavorite: Boolean = false, edibleType: Int = -1) {
        _filter.update { it.copy(onlyFavorite = onlyFavorite, edibleType = edibleType) }
    }

    fun toggleFavorite(recordId: Long) {
        val userId = ServiceLocator.session.userId
        if (userId <= 0) return
        viewModelScope.launch {
            ServiceLocator.recordRepository.toggleFavorite(recordId, userId)
        }
    }
}
