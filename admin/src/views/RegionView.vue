<template>
  <div class="page-card">
    <div class="page-header">
      <div class="page-title">地区管理</div>
      <el-button type="primary" @click="openCreate">新增省份</el-button>
    </div>

    <div class="filter-bar">
      <el-input v-model="keyword" placeholder="搜索省份 / 编码" clearable style="width: 240px" />
      <span class="muted" style="line-height: 32px">
        图鉴按大区关联，App 本地菌讯按用户所选省份的大区匹配
      </span>
    </div>

    <el-table v-loading="loading" :data="filteredItems" stripe max-height="620">
      <el-table-column prop="code" label="编码" width="110" />
      <el-table-column prop="name" label="省份" min-width="130" />
      <el-table-column label="大区" width="130">
        <template #default="{ row }">{{ macroLabel(row.macro) }}</template>
      </el-table-column>
      <el-table-column label="城市数" width="90">
        <template #default="{ row }">{{ row.cities.length }}</template>
      </el-table-column>
      <el-table-column prop="mushroomCount" label="本区图鉴数" width="110" />
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button link type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialogVisible" :title="editing ? '编辑省份' : '新增省份'" width="720px" top="5vh">
      <el-form :model="form" label-width="80px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="编码" required>
              <el-input v-model="form.code" :disabled="editing" placeholder="如 510000" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="省份" required>
              <el-input v-model="form.name" placeholder="如 四川省" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="大区" required>
              <el-select v-model="form.macro" style="width: 100%">
                <el-option v-for="m in MACROS" :key="m.code" :label="m.name" :value="m.code" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item :label="`城市 (${form.cities.length})`">
          <div class="city-editor">
            <div v-for="(city, index) in form.cities" :key="index" class="city-row">
              <el-input v-model="city.code" placeholder="城市编码" style="width: 160px" />
              <el-input v-model="city.name" placeholder="城市名称" />
              <el-button link type="danger" @click="form.cities.splice(index, 1)">删除</el-button>
            </div>
            <div v-if="form.cities.length === 0" class="muted" style="padding: 8px 0">暂无城市</div>
            <el-button plain size="small" @click="form.cities.push({ code: '', name: '' })">
              + 添加城市
            </el-button>
          </div>
        </el-form-item>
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
];

const MACRO_NAMES = Object.fromEntries(MACROS.map((m) => [m.code, m.name]));

const items = ref([]);
const keyword = ref('');
const loading = ref(false);
const dialogVisible = ref(false);
const editing = ref(false);
const saving = ref(false);

const form = reactive({ code: '', name: '', macro: 'SW', cities: [] });

const filteredItems = computed(() => {
  const text = keyword.value.trim().toLowerCase();
  if (!text) return items.value;
  return items.value.filter(
    (item) => item.name.toLowerCase().includes(text) || item.code.toLowerCase().includes(text),
  );
});

function macroLabel(code) {
  return MACRO_NAMES[code] || code || '—';
}

async function load() {
  loading.value = true;
  try {
    const data = await http.get('/admin/regions');
    items.value = data.items;
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  editing.value = false;
  Object.assign(form, { code: '', name: '', macro: 'SW', cities: [] });
  dialogVisible.value = true;
}

function openEdit(row) {
  editing.value = true;
  Object.assign(form, {
    code: row.code,
    name: row.name,
    macro: row.macro,
    cities: row.cities.map((city) => ({ ...city })),
  });
  dialogVisible.value = true;
}

async function save() {
  if (!form.code.trim() || !form.name.trim() || !form.macro) {
    ElMessage.warning('编码、省份、大区不能为空');
    return;
  }
  const cities = form.cities
    .map((city) => ({ code: city.code.trim(), name: city.name.trim() }))
    .filter((city) => city.code && city.name);

  saving.value = true;
  try {
    if (editing.value) {
      await http.put(`/admin/regions/${form.code}`, {
        name: form.name,
        macro: form.macro,
        cities,
      });
      ElMessage.success('已保存');
    } else {
      await http.post('/admin/regions', {
        code: form.code,
        name: form.name,
        macro: form.macro,
        cities,
      });
      ElMessage.success('已创建');
    }
    dialogVisible.value = false;
    load();
  } finally {
    saving.value = false;
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(
      `确定删除省份「${row.name}」吗？这不会影响图鉴按大区的关联。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  await http.delete(`/admin/regions/${row.code}`);
  ElMessage.success('已删除');
  load();
}

onMounted(load);
</script>

<style scoped>
.city-editor {
  width: 100%;
  max-height: 320px;
  overflow-y: auto;
  padding-right: 6px;
}

.city-row {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 8px;
}
</style>
