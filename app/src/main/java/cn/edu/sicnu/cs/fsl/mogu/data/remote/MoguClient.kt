package cn.edu.sicnu.cs.fsl.mogu.data.remote

import com.google.gson.Gson
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.util.concurrent.TimeUnit

/**
 * 后端客户端。服务器地址由设置页决定，变化时自动重建 Retrofit。
 */
object MoguClient {
    const val DEFAULT_SERVER_URL = "http://10.0.2.2:3000"

    private val gson = Gson()
    private var cachedBaseUrl: String? = null
    private var cachedApi: MoguApi? = null

    fun api(serverUrl: String): MoguApi {
        val baseUrl = normalize(serverUrl)
        return synchronized(this) {
            if (baseUrl != cachedBaseUrl || cachedApi == null) {
                val logging = HttpLoggingInterceptor().apply {
                    // 只打印请求行，不输出 Authorization
                    level = HttpLoggingInterceptor.Level.BASIC
                }
                val client = OkHttpClient.Builder()
                    .connectTimeout(6, TimeUnit.SECONDS)
                    // 服务端识别要等 DeepSeek 视觉推理，读超时需明显大于服务端 60s 超时
                    .readTimeout(75, TimeUnit.SECONDS)
                    .writeTimeout(30, TimeUnit.SECONDS)
                    .addInterceptor(logging)
                    .build()
                cachedApi = Retrofit.Builder()
                    .baseUrl(baseUrl)
                    .client(client)
                    .addConverterFactory(GsonConverterFactory.create(gson))
                    .build()
                    .create(MoguApi::class.java)
                cachedBaseUrl = baseUrl
            }
            requireNotNull(cachedApi)
        }
    }

    fun normalize(serverUrl: String): String {
        var url = serverUrl.trim()
        if (url.isEmpty()) url = DEFAULT_SERVER_URL
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            url = "http://$url"
        }
        return if (url.endsWith("/")) url else "$url/"
    }

    /** 从接口错误响应里取出服务端返回的中文提示。 */
    fun errorMessage(error: Throwable): String = when (error) {
        is HttpException -> parseHttpMessage(error) ?: "请求失败（${error.code()}）"
        is UnknownHostException,
        is ConnectException,
        is SocketTimeoutException -> SERVER_UNREACHABLE
        is IOException -> SERVER_UNREACHABLE
        else -> error.message ?: "网络请求失败"
    }

    private fun parseHttpMessage(error: HttpException): String? {
        val body = runCatching { error.response()?.errorBody()?.string() }.getOrNull()
            ?: return null
        return runCatching { gson.fromJson(body, cn.edu.sicnu.cs.fsl.mogu.data.remote.dto.ErrorBody::class.java).message }
            .getOrNull()
            ?.takeIf { it.isNotBlank() }
    }

    private const val SERVER_UNREACHABLE = "无法连接服务器，请检查服务器地址和手机与电脑是否在同一 Wi-Fi"
}
