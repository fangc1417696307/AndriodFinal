import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  { path: '/login', name: 'login', component: () => import('./views/LoginView.vue') },
  {
    path: '/',
    component: () => import('./views/LayoutView.vue'),
    redirect: '/users',
    children: [
      { path: 'users', name: 'users', meta: { title: '用户管理' }, component: () => import('./views/UserView.vue') },
      { path: 'records', name: 'records', meta: { title: '识别记录审核' }, component: () => import('./views/RecordView.vue') },
      { path: 'mushrooms', name: 'mushrooms', meta: { title: '图鉴管理' }, component: () => import('./views/MushroomView.vue') },
      { path: 'categories', name: 'categories', meta: { title: '分类管理' }, component: () => import('./views/CategoryView.vue') },
      { path: 'regions', name: 'regions', meta: { title: '地区管理' }, component: () => import('./views/RegionView.vue') },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach((to) => {
  const token = localStorage.getItem('admin_token');
  if (to.path !== '/login' && !token) return '/login';
  if (to.path === '/login' && token) return '/';
  return true;
});

export default router;
