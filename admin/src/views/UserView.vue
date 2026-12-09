<template>
  <div class="page-card">
    <div class="page-header">
      <div class="page-title">用户管理</div>
      <el-button type="primary" @click="openCreate">新增用户</el-button>
    </div>

    <div class="filter-bar">
      <el-input
        v-model="keyword"
        placeholder="用户名 / 姓名 / 手机号"
        clearable
        style="width: 260px"
        @keyup.enter="reload"
      />
      <el-button type="primary" @click="reload">搜索</el-button>
      <el-button @click="resetSearch">重置</el-button>
    </div>

    <el-table v-loading="loading" :data="items" stripe>
      <el-table-column prop="userId" label="ID" width="70" />
      <el-table-column prop="username" label="用户名" min-width="120" />
      <el-table-column prop="realName" label="姓名" min-width="120" />
      <el-table-column prop="phone" label="手机号" min-width="130">
        <template #default="{ row }">{{ row.phone || '—' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.status === 1 ? 'success' : 'danger'" size="small">
            {{ row.status === 1 ? '正常' : '已禁用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="注册时间" min-width="170">
        <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="250" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button link type="primary" @click="openResetPassword(row)">重置密码</el-button>
          <el-button link :type="row.status === 1 ? 'warning' : 'success'" @click="toggleStatus(row)">
            {{ row.status === 1 ? '禁用' : '启用' }}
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

    <el-dialog v-model="dialogVisible" :title="editing ? '编辑用户' : '新增用户'" width="480px">
      <el-form :model="form" label-width="80px">
        <el-form-item v-if="!editing" label="用户名" required>
          <el-input v-model="form.username" placeholder="3-20 位" />
        </el-form-item>
        <el-form-item v-if="!editing" label="密码" required>
          <el-input v-model="form.password" type="password" show-password placeholder="6-32 位" />
        </el-form-item>
        <el-form-item label="姓名">
          <el-input v-model="form.realName" placeholder="默认与用户名相同" />
        </el-form-item>
        <el-form-item label="手机号">
          <el-input v-model="form.phone" placeholder="可选" />
        </el-form-item>
        <el-form-item label="状态">
          <el-switch v-model="form.status" :active-value="1" :inactive-value="0" />
          <span class="muted" style="margin-left: 8px">{{ form.status === 1 ? '正常' : '已禁用' }}</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="pwdVisible" title="重置密码" width="420px">
      <p class="muted">正在重置用户「{{ pwdTarget?.username }}」的密码。</p>
      <el-input v-model="newPassword" type="password" show-password placeholder="新密码 6-32 位" />
      <template #footer>
        <el-button @click="pwdVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="savePassword">确认重置</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import http from '../api.js';

const items = ref([]);
const total = ref(0);
const page = ref(1);
const size = ref(10);
const keyword = ref('');
const loading = ref(false);

const dialogVisible = ref(false);
const editing = ref(false);
const editingId = ref(null);
const saving = ref(false);

const pwdVisible = ref(false);
const pwdTarget = ref(null);
const newPassword = ref('');

const form = reactive({
  username: '',
  password: '',
  realName: '',
  phone: '',
  status: 1,
});

function emptyForm() {
  return { username: '', password: '', realName: '', phone: '', status: 1 };
}

function formatTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('zh-CN', { hour12: false });
}

async function load() {
  loading.value = true;
  try {
    const data = await http.get('/admin/users', {
      params: { keyword: keyword.value, page: page.value, size: size.value },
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
  keyword.value = '';
  reload();
}

function openCreate() {
  editing.value = false;
  editingId.value = null;
  Object.assign(form, emptyForm());
  dialogVisible.value = true;
}

function openEdit(row) {
  editing.value = true;
  editingId.value = row.userId;
  Object.assign(form, {
    username: row.username,
    password: '',
    realName: row.realName,
    phone: row.phone || '',
    status: row.status,
  });
  dialogVisible.value = true;
}

async function save() {
  if (!editing.value && (!form.username || !form.password)) {
    ElMessage.warning('请填写用户名和密码');
    return;
  }
  if (!form.realName) {
    ElMessage.warning('请填写姓名');
    return;
  }
  saving.value = true;
  try {
    if (editing.value) {
      await http.put(`/admin/users/${editingId.value}`, {
        realName: form.realName,
        phone: form.phone || null,
        status: form.status,
      });
      ElMessage.success('已保存');
    } else {
      await http.post('/admin/users', form);
      ElMessage.success('已创建');
    }
    dialogVisible.value = false;
    load();
  } finally {
    saving.value = false;
  }
}

function openResetPassword(row) {
  pwdTarget.value = row;
  newPassword.value = '';
  pwdVisible.value = true;
}

async function savePassword() {
  if (newPassword.value.length < 6 || newPassword.value.length > 32) {
    ElMessage.warning('密码需为 6-32 位');
    return;
  }
  saving.value = true;
  try {
    await http.post(`/admin/users/${pwdTarget.value.userId}/reset-password`, {
      password: newPassword.value,
    });
    ElMessage.success('密码已重置');
    pwdVisible.value = false;
  } finally {
    saving.value = false;
  }
}

async function toggleStatus(row) {
  const next = row.status === 1 ? 0 : 1;
  await http.patch(`/admin/users/${row.userId}/status`, { status: next });
  row.status = next;
  ElMessage.success(next === 1 ? '已启用' : '已禁用');
}

async function remove(row) {
  try {
    await ElMessageBox.confirm(
      `确定删除用户「${row.username}」吗？该操作不可恢复。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  await http.delete(`/admin/users/${row.userId}`);
  ElMessage.success('已删除');
  if (items.value.length === 1 && page.value > 1) page.value -= 1;
  load();
}

onMounted(load);
</script>
