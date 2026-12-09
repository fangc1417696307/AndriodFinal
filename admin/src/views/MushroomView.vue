<template>
  <div class="page-card">
    <div class="page-header">
      <div class="page-title">图鉴管理</div>
      <el-button type="primary" @click="openCreate">新增图鉴</el-button>
    </div>

    <div class="filter-bar">
      <el-input
        v-model="filters.keyword"
        placeholder="名称 / 别名"
        clearable
        style="width: 220px"
        @keyup.enter="reload"
      />
      <el-select v-model="filters.categoryCode" placeholder="全部分类" clearable style="width: 180px" @change="reload">
        <el-option v-for="c in categories" :key="c.code" :label="c.name" :value="c.code" />
      </el-select>
      <el-select v-model="filters.edibleType" placeholder="全部类型" style="width: 150px" @change="reload">
        <el-option label="全部类型" :value="0" />
        <el-option label="可食用" :value="1" />
        <el-option label="有毒" :value="2" />
        <el-option label="未标注" :value="3" />
      </el-select>
      <el-button type="primary" @click="reload">搜索</el-button>
      <el-button @click="resetSearch">重置</el-button>
    </div>

    <el-table v-loading="loading" :data="items" stripe>
      <el-table-column label="封面" width="80">
        <template #default="{ row }">
          <el-image
            v-if="row.coverImage"
            :src="row.coverImage"
            fit="cover"
            class="cover-thumb"
            :preview-src-list="[row.coverImage]"
            preview-teleported
          />
          <div v-else class="cover-thumb" />
        </template>
      </el-table-column>
      <el-table-column label="名称" min-width="150">
        <template #default="{ row }">
          <div>{{ row.name }}</div>
          <div class="muted" style="font-size: 12px">{{ row.alias || '—' }}</div>
        </template>
      </el-table-column>
      <el-table-column prop="categoryName" label="分类" width="120" />
      <el-table-column label="类型" width="90">
        <template #default="{ row }">
          <el-tag :type="edibleTagType(row.edibleType)" size="small">
            {{ edibleLabel(row.edibleType) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="地区" min-width="150">
        <template #default="{ row }">
          <el-tag v-for="code in row.regions" :key="code" size="small" effect="plain" style="margin-right: 4px">
            {{ macroLabel(code) }}
          </el-tag>
          <span v-if="!row.regions?.length" class="muted">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="viewCount" label="浏览量" width="90" />
      <el-table-column label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="row.status === 1 ? 'success' : 'info'" size="small">
            {{ row.status === 1 ? '上架' : '下架' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="210" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button link :type="row.status === 1 ? 'warning' : 'success'" @click="toggleStatus(row)">
            {{ row.status === 1 ? '下架' : '上架' }}
          </el-button>
          <el-button link type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <div class="pagination">
      <el-pagination
        v-model:current-page="page"
        v-model:page-size="size"
        :total="total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        @current-change="load"
        @size-change="reload"
      />
    </div>

    <el-dialog v-model="dialogVisible" :title="editing ? '编辑图鉴' : '新增图鉴'" width="900px" top="4vh">
      <el-form :model="form" label-width="90px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="名称" required>
              <el-input v-model="form.name" placeholder="必填" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="别名">
              <el-input v-model="form.alias" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="分类" required>
              <el-select v-model="form.categoryCode" placeholder="请选择分类" style="width: 100%">
                <el-option v-for="c in categories" :key="c.code" :label="c.name" :value="c.code" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="类型">
              <el-radio-group v-model="form.edibleType">
                <el-radio :value="1">可食用</el-radio>
                <el-radio :value="2">有毒</el-radio>
                <el-radio :value="3">未标注</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="生长季节">
              <el-input v-model="form.growthSeason" placeholder="如：夏秋季" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="分布地区">
              <el-select
                v-model="form.regions"
                multiple
                filterable
                placeholder="选择大区"
                style="width: 100%"
              >
                <el-option v-for="m in MACROS" :key="m.code" :label="m.name" :value="m.code" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="毒性说明">
              <el-input v-model="form.toxicityDesc" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="食用建议">
              <el-input v-model="form.edibleAdvice" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="形态特征">
              <el-input v-model="form.morphology" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="分布说明">
              <el-input v-model="form.distribution" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="简介">
              <el-input v-model="form.content" type="textarea" :rows="3" />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="封面图">
              <div class="cover-editor">
                <el-upload
                  action="/api/admin/upload"
                  name="file"
                  :headers="uploadHeaders"
                  :show-file-list="false"
                  :before-upload="beforeUpload"
                  :on-success="onUploadSuccess"
                  :on-error="onUploadError"
                >
                  <img v-if="form.coverImage" :src="form.coverImage" class="cover-preview" />
                  <div v-else class="cover-empty">点击上传</div>
                </el-upload>
                <el-button v-if="form.coverImage" link type="danger" @click="form.coverImage = ''">
                  移除封面
                </el-button>
                <span class="muted" style="font-size: 12px">支持 jpg / png / webp，不超过 5MB</span>
              </div>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import http from '../api.js';

const MACROS = [
  { code: 'SW', name: '西南地区' },
  { code: 'SC', name: '华南地区' },
  { code: 'CC', name: '华中地区' },
  { code: 'EC', name: '华东地区' },
  { code: 'NC', name: '华北地区' },
  { code: 'NE', name: '东北地区' },
  { code: 'NW', name: '西北地区' },
  { code: 'NATIONAL', name: '全国' },
];

const MACRO_NAMES = Object.fromEntries(MACROS.map((m) => [m.code, m.name]));

const items = ref([]);
const total = ref(0);
const page = ref(1);
const size = ref(10);
const loading = ref(false);
const categories = ref([]);

const filters = reactive({ keyword: '', categoryCode: '', edibleType: 0 });

const dialogVisible = ref(false);
const editing = ref(false);
const editingId = ref(null);
const saving = ref(false);

const form = reactive(emptyForm());

const uploadHeaders = computed(() => ({
  Authorization: `Bearer ${localStorage.getItem('admin_token')}`,
}));

function emptyForm() {
  return {
    name: '',
    alias: '',
    categoryCode: '',
    edibleType: 3,
    growthSeason: '',
    toxicityDesc: '',
    edibleAdvice: '',
    content: '',
    morphology: '',
    distribution: '',
    coverImage: '',
    regions: [],
  };
}

function edibleLabel(type) {
  return type === 1 ? '可食用' : type === 2 ? '有毒' : '未标注';
}

function edibleTagType(type) {
  return type === 1 ? 'success' : type === 2 ? 'danger' : 'info';
}

function macroLabel(code) {
  return MACRO_NAMES[code] || code;
}

async function loadCategories() {
  const data = await http.get('/admin/categories');
  categories.value = data.items;
}

async function load() {
  loading.value = true;
  try {
    const data = await http.get('/admin/mushrooms', {
      params: {
        keyword: filters.keyword,
        categoryCode: filters.categoryCode,
        edibleType: filters.edibleType,
        page: page.value,
        size: size.value,
      },
    });
    items.value = data.items;
    total.value = data.total;
  } finally {
    loading.value = false;
  }
}

function reload() {
  page.value = 1;
  load();
}

function resetSearch() {
  filters.keyword = '';
  filters.categoryCode = '';
  filters.edibleType = 0;
  reload();
}

function openCreate() {
  editing.value = false;
  editingId.value = null;
  Object.assign(form, emptyForm());
  dialogVisible.value = true;
}

async function openEdit(row) {
  const data = await http.get(`/admin/mushrooms/${row.mushroomId}`);
  const m = data.mushroom;
  editing.value = true;
  editingId.value = m.mushroomId;
  Object.assign(form, {
    name: m.name || '',
    alias: m.alias || '',
    categoryCode: m.categoryCode || '',
    edibleType: m.edibleType || 3,
    growthSeason: m.growthSeason || '',
    toxicityDesc: m.toxicityDesc || '',
    edibleAdvice: m.edibleAdvice || '',
    content: m.content || '',
    morphology: m.morphology || '',
    distribution: m.distribution || '',
    coverImage: m.coverImage || '',
    regions: [...(m.regions || [])],
  });
  dialogVisible.value = true;
}

async function save() {
  if (!form.name.trim()) {
    ElMessage.warning('请填写名称');
    return;
  }
  if (!form.categoryCode) {
    ElMessage.warning('请选择分类');
    return;
  }
  saving.value = true;
  try {
    if (editing.value) {
      await http.put(`/admin/mushrooms/${editingId.value}`, form);
      ElMessage.success('已保存');
    } else {
      await http.post('/admin/mushrooms', form);
      ElMessage.success('已创建');
    }
    dialogVisible.value = false;
    load();
  } finally {
    saving.value = false;
  }
}

async function toggleStatus(row) {
  const next = row.status === 1 ? 0 : 1;
  await http.patch(`/admin/mushrooms/${row.mushroomId}/status`, { status: next });
  row.status = next;
  ElMessage.success(next === 1 ? '已上架' : '已下架');
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(
      `确定删除图鉴「${row.name}」吗？该操作不可恢复。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  await http.delete(`/admin/mushrooms/${row.mushroomId}`);
  ElMessage.success('已删除');
  if (items.value.length === 1 && page.value > 1) page.value -= 1;
  load();
}

function beforeUpload(file) {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    ElMessage.warning('仅支持 jpg / png / webp 图片');
    return false;
  }
  if (file.size > 5 * 1024 * 1024) {
    ElMessage.warning('图片不能超过 5MB');
    return false;
  }
  return true;
}

function onUploadSuccess(response) {
  form.coverImage = response.url;
  ElMessage.success('封面已上传');
}

function onUploadError() {
  ElMessage.error('封面上传失败，请检查登录状态或图片格式');
}

onMounted(async () => {
  await loadCategories();
  load();
});
</script>

<style scoped>
.cover-editor {
  display: flex;
  align-items: center;
  gap: 12px;
}

.cover-preview,
.cover-empty {
  width: 120px;
  height: 90px;
  border-radius: 8px;
  object-fit: cover;
}

.cover-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px dashed #c0c4cc;
  color: #909399;
  font-size: 13px;
  background: #fafafa;
  cursor: pointer;
}
</style>
