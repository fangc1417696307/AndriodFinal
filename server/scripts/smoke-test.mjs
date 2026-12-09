/**
 * 后端接口冒烟测试：覆盖管理员登录、图鉴/分类/地区/用户 CRUD、App 登录注册。
 * 运行：node scripts/smoke-test.mjs
 */
const BASE = process.env.BASE || 'http://localhost:3000';

let passed = 0;
let failed = 0;

function check(name, condition, detail) {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${name}`, detail ?? '');
  }
}

async function request(method, url, { token, body } = {}) {
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

console.log('健康检查');
const health = await request('GET', '/api/health');
check('GET /api/health', health.status === 200 && health.data?.ok === true, health);

console.log('管理员登录');
const adminLogin = await request('POST', '/api/admin/login', {
  body: { username: 'admin', password: 'admin123' },
});
check('管理员登录成功', adminLogin.status === 200 && !!adminLogin.data?.token, adminLogin);
const adminToken = adminLogin.data.token;

console.log('App 演示账号登录');
const demoLogin = await request('POST', '/api/auth/login', {
  body: { username: 'demo', password: '123456' },
});
check('demo/123456 登录成功', demoLogin.status === 200 && demoLogin.data?.user?.userId > 0, demoLogin);

console.log('分类 CRUD');
const catCreate = await request('POST', '/api/admin/categories', {
  token: adminToken,
  body: { code: 'TEST_FAMILY', name: '测试科', sort: 99, remark: '冒烟测试' },
});
check('新增分类', catCreate.status === 200 && catCreate.data?.categoryId > 0, catCreate);
const catId = catCreate.data.categoryId;
const catUpdate = await request('PUT', `/api/admin/categories/${catId}`, {
  token: adminToken,
  body: { code: 'TEST_FAMILY', name: '测试科（改）', sort: 99, remark: null },
});
check('编辑分类', catUpdate.status === 200, catUpdate);
const catList = await request('GET', '/api/admin/categories', { token: adminToken });
check(
  '分类列表含新增项',
  catList.data?.items?.some((item) => item.categoryId === catId && item.name === '测试科（改）'),
  catList.data,
);

console.log('图鉴 CRUD');
const mushCreate = await request('POST', '/api/admin/mushrooms', {
  token: adminToken,
  body: {
    name: '冒烟测试菇',
    alias: '测试别名',
    categoryCode: 'TEST_FAMILY',
    edibleType: 2,
    growthSeason: '夏季',
    toxicityDesc: '测试毒性',
    edibleAdvice: '不可食用',
    content: '测试描述',
    morphology: '测试形态',
    distribution: '测试分布',
    regions: ['NC', 'SW'],
  },
});
check('新增图鉴', mushCreate.status === 200 && mushCreate.data?.mushroomId > 0, mushCreate);
const mushId = mushCreate.data.mushroomId;

const mushDetail = await request('GET', `/api/admin/mushrooms/${mushId}`, { token: adminToken });
check(
  '图鉴详情字段与地区正确',
  mushDetail.data?.mushroom?.name === '冒烟测试菇'
    && mushDetail.data?.mushroom?.regions?.sort().join(',') === 'NC,SW',
  mushDetail.data,
);

const mushSearch = await request('GET', `/api/admin/mushrooms?keyword=${encodeURIComponent('冒烟测试')}`, {
  token: adminToken,
});
check('中文关键字搜索命中', mushSearch.data?.total === 1, mushSearch.data);

const mushUpdate = await request('PUT', `/api/admin/mushrooms/${mushId}`, {
  token: adminToken,
  body: {
    name: '冒烟测试菇（改）',
    categoryCode: 'TEST_FAMILY',
    edibleType: 1,
    regions: ['EC'],
  },
});
check('编辑图鉴', mushUpdate.status === 200, mushUpdate);

const mushSync = await request('GET', '/api/sync');
const synced = mushSync.data?.mushrooms?.find((item) => item.mushroomId === mushId);
check(
  'App 同步接口返回新图鉴',
  synced?.name === '冒烟测试菇（改）' && synced?.categoryName === '测试科（改）',
  synced,
);
check(
  '同步接口包含地区关联',
  mushSync.data?.mushroomRegions?.some((item) => item.mushroomId === mushId && item.regionCode === 'EC'),
);

const mushOff = await request('PATCH', `/api/admin/mushrooms/${mushId}/status`, {
  token: adminToken,
  body: { status: 0 },
});
check('下架图鉴', mushOff.status === 200, mushOff);
const syncAfterOff = await request('GET', '/api/sync');
check(
  '下架后同步接口不再返回',
  !syncAfterOff.data?.mushrooms?.some((item) => item.mushroomId === mushId),
);
await request('PATCH', `/api/admin/mushrooms/${mushId}/status`, {
  token: adminToken,
  body: { status: 1 },
});

console.log('用户管理');
const userCreate = await request('POST', '/api/admin/users', {
  token: adminToken,
  body: { username: 'smoketest', password: '123456', realName: '冒烟用户', phone: '13800000000' },
});
check('新增用户', userCreate.status === 200 && userCreate.data?.user?.userId > 0, userCreate);
const userId = userCreate.data.user.userId;

const userLogin = await request('POST', '/api/auth/login', {
  body: { username: 'smoketest', password: '123456' },
});
check('新用户可登录', userLogin.status === 200 && !!userLogin.data?.token, userLogin);

const userUpdate = await request('PUT', `/api/admin/users/${userId}`, {
  token: adminToken,
  body: { realName: '冒烟用户（改）', phone: null, status: 1 },
});
check('编辑用户', userUpdate.status === 200 && userUpdate.data?.user?.realName === '冒烟用户（改）', userUpdate);

const resetPwd = await request('POST', `/api/admin/users/${userId}/reset-password`, {
  token: adminToken,
  body: { password: '654321' },
});
check('管理员重置密码', resetPwd.status === 200, resetPwd);
const loginNewPwd = await request('POST', '/api/auth/login', {
  body: { username: 'smoketest', password: '654321' },
});
check('新密码可登录', loginNewPwd.status === 200, loginNewPwd);

const disable = await request('PATCH', `/api/admin/users/${userId}/status`, {
  token: adminToken,
  body: { status: 0 },
});
check('禁用用户', disable.status === 200, disable);
const loginDisabled = await request('POST', '/api/auth/login', {
  body: { username: 'smoketest', password: '654321' },
});
check('禁用后无法登录', loginDisabled.status === 403, loginDisabled);

console.log('地区 CRUD');
const regionCreate = await request('POST', '/api/admin/regions', {
  token: adminToken,
  body: {
    code: 'TEST_PROV',
    name: '测试省',
    macro: 'NC',
    cities: [{ code: 'TEST_CITY', name: '测试市' }],
  },
});
check('新增地区', regionCreate.status === 200, regionCreate);
const regionUpdate = await request('PUT', '/api/admin/regions/TEST_PROV', {
  token: adminToken,
  body: { name: '测试省（改）', macro: 'SW', cities: [] },
});
check('编辑地区', regionUpdate.status === 200, regionUpdate);

console.log('清理测试数据');
const delMush = await request('DELETE', `/api/admin/mushrooms/${mushId}`, { token: adminToken });
check('删除图鉴', delMush.status === 200, delMush);
const delCatInUse = await request('DELETE', `/api/admin/categories/${catId}`, { token: adminToken });
check('删除图鉴后分类可删除', delCatInUse.status === 200, delCatInUse);
const delRegion = await request('DELETE', '/api/admin/regions/TEST_PROV', { token: adminToken });
check('删除地区', delRegion.status === 200, delRegion);
const delUser = await request('DELETE', `/api/admin/users/${userId}`, { token: adminToken });
check('删除用户', delUser.status === 200, delUser);

console.log(`\n结果：通过 ${passed} 项，失败 ${failed} 项`);
process.exit(failed === 0 ? 0 : 1);
