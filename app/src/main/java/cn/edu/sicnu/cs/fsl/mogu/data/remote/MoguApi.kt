package cn.edu.sicnu.cs.fsl.mogu.data.remote

import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.AuthResponse
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.ChangePasswordRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.FavoriteRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.FavoriteResponse
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.IdentifyResponse
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.LoginRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.MeResponse
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.ProfileRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.RecordDetailResponse
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.RecordsResponse
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.RegisterRequest
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.SimpleResponse
import cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.SyncResponse
import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Part
import retrofit2.http.PartMap
import retrofit2.http.Path
import retrofit2.http.Query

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

    /** 服务端识别：上传图片，后端调用 DeepSeek 并落库记录。 */
    @Multipart
    @POST("api/identify")
    suspend fun identify(
        @Header("Authorization") authorization: String,
        @Part file: MultipartBody.Part,
    ): IdentifyResponse

    /** 上传升级前只存在手机里的旧识别记录。 */
    @Multipart
    @POST("api/records/import")
    suspend fun importRecord(
        @Header("Authorization") authorization: String,
        @PartMap fields: Map<String, RequestBody>,
        @Part file: MultipartBody.Part? = null,
    ): RecordDetailResponse

    @GET("api/records")
    suspend fun records(
        @Header("Authorization") authorization: String,
        @Query("page") page: Int = 1,
        @Query("size") size: Int = 100,
        @Query("favorite") favorite: Int? = null,
        @Query("keyword") keyword: String? = null,
    ): RecordsResponse

    @GET("api/records/{id}")
    suspend fun recordDetail(
        @Header("Authorization") authorization: String,
        @Path("id") recordId: Long,
    ): RecordDetailResponse

    @PUT("api/records/{id}/favorite")
    suspend fun favorite(
        @Header("Authorization") authorization: String,
        @Path("id") recordId: Long,
        @Body body: FavoriteRequest,
    ): FavoriteResponse

    @DELETE("api/records/{id}")
    suspend fun deleteRecord(
        @Header("Authorization") authorization: String,
        @Path("id") recordId: Long,
    ): SimpleResponse
}
