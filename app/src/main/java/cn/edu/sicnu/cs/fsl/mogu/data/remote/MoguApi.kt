package cn.edu.sicnu.cs.fsl.mogu.data.remote

import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.AuthResponse
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.ChangePasswordRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.LoginRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.MeResponse
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.ProfileRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.RegisterRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.SimpleResponse
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.SyncResponse
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path

/** 管理端后端为 App 提供的接口。 */
interface MoguApi {
    @POST("api/auth/login")
    suspend fun login(@Body body: LoginRequest): AuthResponse

    @POST("api/auth/register")
    suspend fun register(@Body body: RegisterRequest): AuthResponse

    @GET("api/auth/me")
    suspend fun me(@Header("Authorization") authorization: String): MeResponse

    @PUT("api/auth/profile")
    suspend fun updateProfile(
        @Header("Authorization") authorization: String,
        @Body body: ProfileRequest,
    ): MeResponse

    @POST("api/auth/change-password")
    suspend fun changePassword(
        @Header("Authorization") authorization: String,
        @Body body: ChangePasswordRequest,
    ): SimpleResponse

    @GET("api/sync")
    suspend fun sync(): SyncResponse

    @POST("api/sync/view/{id}")
    suspend fun increaseView(@Path("id") mushroomId: Int): SimpleResponse
}
