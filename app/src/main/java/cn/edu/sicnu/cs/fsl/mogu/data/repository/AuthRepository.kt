package cn.edu.sicnu.cs.fsl.mogu.data.repository

import cn.edu.sicnu.cs.fsl.mogu.data.local.dao.UserDao
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.UserEntity
import cn.edu.sicnu.cs.fsl.mogu.data.remote.MoguClient
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.ChangePasswordRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.LoginRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.ProfileRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.RegisterRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.toEntity
import cn.edu.sicnu.cs.fsl.mogu.util.AppSettings
import cn.edu.sicnu.cs.fsl.mogu.util.PasswordHasher
import cn.edu.sicnu.cs.fsl.mogu.util.SessionManager
import java.io.IOException
import retrofit2.HttpException

/**
 * 登录注册与个人资料优先走后端，服务端用户表是权威数据源。
 *
 * 离线兜底：每次在线登录成功后，在本机保存一份密码哈希副本；
 * 服务器连不上时允许已在本机登录过的账号离线登录，可继续使用缓存的图鉴与记录。
 * 服务器明确返回“密码错误/账号禁用”时不会降级，避免绕过管理端。
 */
class AuthRepository(
    private val userDao: UserDao,
    private val session: SessionManager,
    private val settings: AppSettings,
) {
    suspend fun login(username: String, password: String): Result<UserEntity> {
        val name = username.trim()
        if (name.isEmpty() || password.isEmpty()) {
            return Result.failure(IllegalArgumentException("请输入用户名和密码"))
        }
        return try {
            val response = MoguClient.api(settings.serverUrl)
                .login(LoginRequest(name, password))
            val user = response.user.toEntity()
            session.save(user.userId, user.username, response.token, user.realName, user.phone, user.avatar)
            rememberCredential(user, password)
            Result.success(user)
        } catch (error: Exception) {
            if (isNetworkError(error)) {
                val offlineUser = verifyOffline(name, password)
                if (offlineUser != null) {
                    session.save(
                        offlineUser.userId,
                        offlineUser.username,
                        "",
                        offlineUser.realName,
                        offlineUser.phone,
                        offlineUser.avatar,
                    )
                    Result.success(offlineUser)
                } else {
                    Result.failure(Exception(MoguClient.errorMessage(error)))
                }
            } else {
                // 服务器已响应（密码错误、被禁用等），直接使用服务端提示
                Result.failure(Exception(MoguClient.errorMessage(error)))
            }
        }
    }

    suspend fun register(username: String, password: String): Result<UserEntity> {
        val name = username.trim()
        if (name.length !in 3..20) {
            return Result.failure(IllegalArgumentException("用户名需为 3-20 位"))
        }
        if (password.length !in 6..32) {
            return Result.failure(IllegalArgumentException("密码需为 6-32 位"))
        }
        return try {
            val response = MoguClient.api(settings.serverUrl)
                .register(RegisterRequest(name, password))
            val user = response.user.toEntity()
            session.save(user.userId, user.username, response.token, user.realName, user.phone, user.avatar)
            rememberCredential(user, password)
            Result.success(user)
        } catch (error: Exception) {
            Result.failure(Exception(MoguClient.errorMessage(error)))
        }
    }

    /**
     * 优先从服务器刷新资料；网络不可用时退回本地缓存（含离线登录态）。
     * 只有服务器明确返回令牌失效/账号禁用时才清除登录态。
     */
    suspend fun currentUser(): UserEntity? {
        if (!session.isLoggedIn) return null
        val token = session.token
        if (token.isNullOrBlank()) return session.toUserEntity()
        return try {
            val response = MoguClient.api(settings.serverUrl).me("Bearer $token")
            val user = response.user.toEntity()
            session.save(user.userId, user.username, token, user.realName, user.phone, user.avatar)
            user
        } catch (error: HttpException) {
            if (error.code() == 401 || error.code() == 403) {
                session.clear()
                null
            } else {
                session.toUserEntity()
            }
        } catch (error: Exception) {
            session.toUserEntity()
        }
    }

    suspend fun updateProfile(realName: String, phone: String?, avatar: String?): Result<Unit> {
        val token = session.token
        if (token.isNullOrBlank()) {
            return Result.failure(IllegalStateException("当前离线登录，联网并重新登录后才能修改资料"))
        }
        return try {
            val response = MoguClient.api(settings.serverUrl).updateProfile(
                "Bearer $token",
                ProfileRequest(realName.trim(), phone?.trim()?.takeIf { it.isNotEmpty() }, avatar),
            )
            session.updateProfile(
                response.user.realName,
                response.user.phone,
                response.user.avatar,
            )
            userDao.updateProfile(
                response.user.userId,
                response.user.realName,
                response.user.phone,
                response.user.avatar,
            )
            Result.success(Unit)
        } catch (error: Exception) {
            Result.failure(Exception(MoguClient.errorMessage(error)))
        }
    }

    suspend fun changePassword(oldPassword: String, newPassword: String): Result<Unit> {
        val token = session.token
        if (token.isNullOrBlank()) {
            return Result.failure(IllegalStateException("当前离线登录，联网并重新登录后才能修改密码"))
        }
        if (newPassword.length !in 6..32) {
            return Result.failure(IllegalArgumentException("新密码需为 6-32 位"))
        }
        return try {
            MoguClient.api(settings.serverUrl)
                .changePassword("Bearer $token", ChangePasswordRequest(oldPassword, newPassword))
            // 同步更新本地离线凭据，避免断网时仍能用旧密码登录
            session.toUserEntity()?.let { rememberCredential(it, newPassword) }
            Result.success(Unit)
        } catch (error: HttpException) {
            if (error.code() == 401) session.clear()
            Result.failure(Exception(MoguClient.errorMessage(error)))
        } catch (error: Exception) {
            Result.failure(Exception(MoguClient.errorMessage(error)))
        }
    }

    fun logout() = session.clear()

    /** 只在网络层失败时降级，HTTP 业务错误不降级。 */
    private fun isNetworkError(error: Throwable): Boolean =
        error is IOException && error !is HttpException

    /** 保存本机离线凭据：随机盐 + 与本地 PasswordHasher 一致的哈希，不存明文。 */
    private suspend fun rememberCredential(user: UserEntity, password: String) {
        val salt = PasswordHasher.newSalt()
        userDao.insert(
            user.copy(
                passwordHash = PasswordHasher.hash(password, salt),
                passwordSalt = salt,
            ),
        )
    }

    private suspend fun verifyOffline(username: String, password: String): UserEntity? {
        val local = userDao.findByUsername(username) ?: return null
        if (local.passwordHash.isBlank() || local.passwordSalt.isBlank()) return null
        return if (PasswordHasher.verify(password, local.passwordSalt, local.passwordHash)) {
            local
        } else {
            null
        }
    }
}
