<template>
  <div class="page-card">
    <div class="page-header">
      <div class="page-title">分类管理</div>
      <el-button type="primary" @click="openCreate">新增分类</el-button>
    </div>

    <el-table v-loading="loading" :data="items" stripe>
      <el-table-column prop="categoryId" label="ID" width="70" />
      <el-table-column prop="code" label="编码" min-width="160" />
      <el-table-column prop="name" label="名称" min-width="140" />
      <el-table-column prop="sort" label="排序" width="80" />
      <el-table-column prop="mushroomCount" label="图鉴数" width="90" />
      <el-table-column prop="remark" label="备注" min-width="200">
        <template #default="{ row }">{{ row.remark || '—' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="140" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button link type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialogVisible" :title="editing ? '编辑分类' : '新增分类'" width="480px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="编码" required>
          <el-input v-model="form.code" placeholder="如 BOLETACEAE" />
        </el-form-item>
        <el-form-item label="名称" required>
          <el-input v-model="form.name" placeholder="如 牛肝菌科" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sort" :min="0" :max="999" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="3" />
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
import { onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import http from '../api.js';

const items = ref([]);
const loading = ref(false);
const dialogVisible = ref(false);
const editing = ref(false);
const editingId = ref(null);
const saving = ref(false);

const form = reactive({ code: '', name: '', sort: 0, remark: '' });

function emptyForm() {
  return { code: '', name: '', sort: 0, remark: '' };
}

async function load() {
  loading.value = true;
  try {
    const data = await http.get('/admin/categories');
    items.value = data.items;
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  editing.value = false;
  editingId.value = null;
  Object.assign(form, emptyForm());
  dialogVisible.value = true;
}

function openEdit(row) {
  editing.value = true;
  editingId.value = row.categoryId;
  Object.assign(form, {
    code: row.code,
    name: row.name,
    sort: row.sort,
    remark: row.remark || '',
  });
  dialogVisible.value = true;
}

async function save() {
  if (!form.code.trim() || !form.name.trim()) {
    ElMessage.warning('编码和名称不能为空');
    return;
  }
  saving.value = true;
  try {
    if (editing.value) {
      await http.put(`/admin/categories/${editingId.value}`, form);
      ElMessage.success('已保存');
    } else {
      await http.post('/admin/categories', form);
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
      `确定删除分类「${row.name}」吗？${row.mushroomCount > 0 ? '该分类下仍有图鉴，需先调整。' : ''}`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  await http.delete(`/admin/categories/${row.categoryId}`);
  ElMessage.success('已删除');
  load();
}

onMounted(load);
</script>
