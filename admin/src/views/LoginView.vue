<template>
  <div class="login-wrap">
    <div class="login-card">
      <div class="brand">
        <div class="logo">🍄</div>
        <h1>Mogu 蘑菇图鉴</h1>
        <p>管理后台</p>
      </div>
      <el-form :model="form" label-position="top" @submit.prevent="submit">
        <el-form-item label="管理员账号">
          <el-input v-model="form.username" size="large" placeholder="admin" @keyup.enter="submit" />
        </el-form-item>
        <el-form-item label="密码">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            size="large"
            placeholder="admin123"
            @keyup.enter="submit"
          />
        </el-form-item>
        <el-button type="primary" size="large" style="width: 100%" :loading="loading" @click="submit">
          登录
        </el-button>
      </el-form>
      <p class="hint">默认账号：admin / admin123</p>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import http from '../api.js';

const router = useRouter();
const loading = ref(false);
const form = reactive({ username: 'admin', password: '' });

async function submit() {
  if (!form.username || !form.password) {
    ElMessage.warning('请输入账号和密码');
    return;
  }
  loading.value = true;
  try {
    const data = await http.post('/admin/login', form);
    localStorage.setItem('admin_token', data.token);
    localStorage.setItem('admin_name', data.admin.username);
    router.push('/users');
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-wrap {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #e8f5ec 0%, #d9ecf2 100%);
}

.login-card {
  width: 380px;
  padding: 34px 36px 26px;
  background: #fff;
  border-radius: 14px;
  box-shadow: 0 12px 40px rgba(31, 41, 55, 0.12);
}

.brand {
  text-align: center;
  margin-bottom: 24px;
}

.logo {
  font-size: 42px;
  line-height: 1;
}

.brand h1 {
  font-size: 20px;
  margin: 10px 0 4px;
  color: #1f2937;
}

.brand p {
  margin: 0;
  color: #6b7280;
  font-size: 13px;
}

.hint {
  margin: 18px 0 0;
  text-align: center;
  color: #9ca3af;
  font-size: 12px;
}
</style>
