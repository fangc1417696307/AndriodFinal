package cn.edu.sicnu.cs.fsl.mogu.data.remote.dto

import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.CategoryEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.MushroomEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.RegionEntity
import cn.edu.sicnu.cs.fsl.mogu.data.local.entity.UserEntity

/** 服务端接口的数据模型，字段名与服务端 JSON 保持一致。 */

data class LoginRequest(
    val username: String,
    val password: String,
)

data class RegisterRequest(
    val username: String,
    val password: String,
)

data class ProfileRequest(
    val realName: String,
    val phone: String?,
    val avatar: String?,
)

data class ChangePasswordRequest(
    val oldPassword: String,
    val newPassword: String,
)

data class UserDto(
    val userId: Long,
    val username: String,
    val realName: String,
    val phone: String?,
    val avatar: String?,
    val status: Int,
    val createdAt: Long,
)

data class AuthResponse(
    val token: String,
    val user: UserDto,
)

data class MeResponse(
    val user: UserDto,
)

data class SimpleResponse(
    val ok: Boolean? = null,
)

data class MushroomDto(
    val mushroomId: Int,
    val name: String,
    val alias: String?,
    val categoryCode: String,
    val categoryName: String,
    val edibleType: Int,
    val growthSeason: String?,
    val toxicityDesc: String?,
    val edibleAdvice: String?,
    val content: String?,
    val morphology: String?,
    val distribution: String?,
    val coverImage: String?,
    val viewCount: Int,
    val status: Int,
)

data class CategoryDto(
    val categoryId: Long,
    val code: String,
    val name: String,
    val sort: Int,
    val remark: String?,
)

data class RegionDto(
    val code: String,
    val name: String,
    val macro: String,
    val citiesJson: String,
)

data class MushroomRegionDto(
    val mushroomId: Int,
    val regionCode: String,
)

data class SyncResponse(
    val serverTime: Long,
    val mushrooms: List<MushroomDto>,
    val categories: List<CategoryDto>,
    val regions: List<RegionDto>,
    val mushroomRegions: List<MushroomRegionDto>,
)

data class ErrorBody(
    val message: String? = null,
)

fun UserDto.toEntity(): UserEntity = UserEntity(
    userId = userId,
    username = username,
    // 密码只保存在服务端，本地不再保存哈希。
    passwordHash = "",
    passwordSalt = "",
    realName = realName,
    phone = phone,
    avatar = avatar,
    createdAt = createdAt,
)

fun MushroomDto.toEntity(): MushroomEntity = MushroomEntity(
    mushroomId = mushroomId,
    name = name,
    alias = alias,
    categoryCode = categoryCode,
    categoryName = categoryName,
    edibleType = edibleType,
    growthSeason = growthSeason,
    toxicityDesc = toxicityDesc,
    edibleAdvice = edibleAdvice,
    content = content,
    morphology = morphology,
    distribution = distribution,
    coverImage = coverImage,
    viewCount = viewCount,
    status = status,
)

fun CategoryDto.toEntity(): CategoryEntity = CategoryEntity(
    categoryId = categoryId,
    code = code,
    name = name,
    sort = sort,
    remark = remark,
)

fun RegionDto.toEntity(): RegionEntity = RegionEntity(
    code = code,
    name = name,
    macro = macro,
    citiesJson = citiesJson,
)
