package cn.edu.sicnu.cs.fsl.mogu.util

import android.content.Context
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.UserEntity
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * 登录态保存在 SharedPreferences：用户 id、用户名、服务端令牌和资料缓存。
 * 令牌只在 App 本机保存，资料缓存用于断网时个人中心仍能显示。
 */
class SessionManager(context: Context) {
    private val prefs = context.getSharedPreferences("mogu_session", Context.MODE_PRIVATE)

    private val _userIdFlow = MutableStateFlow(prefs.getLong(KEY_USER_ID, 0L))
    val userIdFlow: StateFlow<Long> = _userIdFlow.asStateFlow()

    private val _isLoggedInFlow = MutableStateFlow(_userIdFlow.value > 0)
    val isLoggedInFlow: StateFlow<Boolean> = _isLoggedInFlow.asStateFlow()

    val userId: Long
        get() = _userIdFlow.value

    val username: String?
        get() = prefs.getString(KEY_USERNAME, null)

    val token: String?
        get() = prefs.getString(KEY_TOKEN, null)

    val realName: String
        get() = prefs.getString(KEY_REAL_NAME, username).orEmpty()

    val phone: String?
        get() = prefs.getString(KEY_PHONE, null)

    val avatar: String?
        get() = prefs.getString(KEY_AVATAR, null)

    val isLoggedIn: Boolean
        get() = userId > 0

    /** 离线登录：没有服务端令牌，但本机凭据校验通过。 */
    val isOffline: Boolean
        get() = isLoggedIn && token.isNullOrBlank()

    fun save(
        userId: Long,
        username: String,
        token: String,
        realName: String,
        phone: String?,
        avatar: String?,
    ) {
        prefs.edit()
            .putLong(KEY_USER_ID, userId)
            .putString(KEY_USERNAME, username)
            .putString(KEY_TOKEN, token)
            .putString(KEY_REAL_NAME, realName)
            .putString(KEY_PHONE, phone)
            .putString(KEY_AVATAR, avatar)
            .apply()
        _userIdFlow.value = userId
        _isLoggedInFlow.value = true
    }

    fun updateProfile(realName: String, phone: String?, avatar: String?) {
        prefs.edit()
            .putString(KEY_REAL_NAME, realName)
            .putString(KEY_PHONE, phone)
            .putString(KEY_AVATAR, avatar)
            .apply()
    }

    /** 断网时用本地缓存构造当前用户，避免个人中心被误判为未登录。 */
    fun toUserEntity(): UserEntity? {
        val id = userId
        if (id <= 0) return null
        return UserEntity(
            userId = id,
            username = username.orEmpty(),
            passwordHash = "",
            passwordSalt = "",
            realName = realName.ifBlank { username.orEmpty() },
            phone = phone,
            avatar = avatar,
        )
    }

    fun clear() {
        prefs.edit().clear().apply()
        _userIdFlow.value = 0L
        _isLoggedInFlow.value = false
    }

    private companion object {
        const val KEY_USER_ID = "user_id"
        const val KEY_USERNAME = "username"
        const val KEY_TOKEN = "token"
        const val KEY_REAL_NAME = "real_name"
        const val KEY_PHONE = "phone"
        const val KEY_AVATAR = "avatar"
    }
}
