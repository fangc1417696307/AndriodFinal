<template>
  <el-container class="layout">
    <el-aside width="220px" class="aside">
      <div class="logo">🍄 Mogu 管理后台</div>
      <el-menu
        :default-active="route.path"
        router
        background-color="#1f2937"
        text-color="#cbd5e1"
        active-text-color="#6ee7a8"
        class="menu"
      >
        <el-menu-item index="/users">用户管理</el-menu-item>
        <el-menu-item index="/records">识别记录审核</el-menu-item>
        <el-menu-item index="/mushrooms">图鉴管理</el-menu-item>
        <el-menu-item index="/categories">分类管理</el-menu-item>
        <el-menu-item index="/regions">地区管理</el-menu-item>
      </el-menu>
      <div class="aside-foot">手机与电脑需连接同一 Wi-Fi</div>
    </el-aside>
    <el-container>
      <el-header class="header">
        <span class="header-title">{{ route.meta.title }}</span>
        <div class="header-right">
          <span class="muted">{{ adminName }}</span>
          <el-button link type="danger" @click="logout">退出登录</el-button>
        </div>
      </el-header>
      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();
const adminName = computed(() => localStorage.getItem('admin_name') || '管理员');

function logout() {
  localStorage.removeItem('admin_token');
  localStorage.removeItem('admin_name');
  router.replace('/login');
}
</script>

<style scoped>
.layout {
  height: 100%;
}

.aside {
  background: #1f2937;
  display: flex;
  flex-direction: column;
}

.logo {
  height: 64px;
  display: flex;
  align-items: center;
  padding: 0 20px;
  color: #fff;
  font-weight: 600;
  font-size: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.menu {
  border-right: none;
  flex: 1;
}

.aside-foot {
  padding: 14px 20px;
  font-size: 12px;
  color: #64748b;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.header {
  height: 64px;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
}

.header-title {
  font-size: 16px;
  font-weight: 600;
  color: #1f2937;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 14px;
}

.main {
  padding: 20px;
  background: #f5f7fa;
}
</style>
