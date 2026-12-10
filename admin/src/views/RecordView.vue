<template>
  <div class="page-card">
    <div class="page-header">
      <div class="page-title">识别记录审核</div>
      <el-button @click="load">刷新</el-button>
    </div>

    <div class="filter-bar">
      <el-input
        v-model="keyword"
        placeholder="识别名称关键词"
        clearable
        style="width: 220px"
        @keyup.enter="reload"
      />
      <el-select
        v-model="reviewStatus"
        placeholder="审核状态"
        clearable
        style="width: 150px"
        @change="reload"
      >
        <el-option label="待审核" :value="0" />
        <el-option label="审核通过" :value="1" />
        <el-option label="审核驳回" :value="2" />
      </el-select>
      <el-input
        v-model="userId"
        placeholder="用户 ID"
        clearable
        style="width: 120px"
        @keyup.enter="reload"
      />
      <el-button type="primary" @click="reload">搜索</el-button>
      <el-button @click="resetSearch">重置</el-button>
    </div>

    <el-table v-loading="loading" :data="items" stripe>
      <el-table-column prop="recordId" label="ID" width="70" />
      <el-table-column label="图片" width="90">
        <template #default="{ row }">
          <el-image
            v-if="row.imageUrl"
            :src="row.imageUrl"
            :preview-src-list="[row.imageUrl]"
            preview-teleported
            fit="cover"
            style="width: 56px; height: 56px; border-radius: 6px"
          />
          <span v-else class="muted">—</span>
        </template>
      </el-table-column>
      <el-table-column label="用户" min-width="110">
        <template #default="{ row }">{{ row.username || '—' }}</template>
      </el-table-column>
      <el-table-column prop="predictedName" label="识别结果" min-width="130" />
      <el-table-column label="可食性" width="90">
        <template #default="{ row }">
          <el-tag :type="edibleTag(row.edibleType).type" size="small">
            {{ edibleTag(row.edibleType).label }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="置信度" width="90">
        <template #default="{ row }">
          {{ Math.round((row.confidence || 0) * 100) }}%
        </template>
      </el-table-column>
      <el-table-column label="收藏" width="70">
        <template #default="{ row }">{{ row.favorite === 1 ? '★' : '—' }}</template>
      </el-table-column>
      <el-table-column label="审核状态" width="110">
        <template #default="{ row }">
          <el-tooltip
            v-if="row.reviewRemark"
            :content="row.reviewRemark"
            placement="top"
          >
            <el-tag :type="reviewTag(row.reviewStatus).type" size="small">
              {{ reviewTag(row.reviewStatus).label }}
            </el-tag>
          </el-tooltip>
          <el-tag v-else :type="reviewTag(row.reviewStatus).type" size="small">
            {{ reviewTag(row.reviewStatus).label }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="识别时间" min-width="165">
        <template #default="{ row }">{{ formatTime(row.identifyTime) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="100" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openReview(row)">审核</el-button>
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

    <el-dialog v-model="reviewVisible" title="审核识别记录" width="520px">
      <div v-if="target">
        <p class="muted">
          记录 #{{ target.recordId }} · {{ target.predictedName }} · {{ target.username || '未知用户' }}
        </p>
        <el-radio-group v-model="reviewForm.reviewStatus" style="margin-top: 12px">
          <el-radio :value="1">通过</el-radio>
          <el-radio :value="2">驳回</el-radio>
          <el-radio :value="0">重置为待审核</el-radio>
        </el-radio-group>
        <el-input
          v-model="reviewForm.reviewRemark"
          type="textarea"
          :rows="3"
          maxlength="200"
          show-word-limit
          placeholder="审核备注（可选）"
          style="margin-top: 14px"
        />
      </div>
      <template #footer>
        <el-button @click="reviewVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitReview">提交</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import http from '../api.js';

const items = ref([]);
const total = ref(0);
const page = ref(1);
const size = ref(10);
const keyword = ref('');
const userId = ref('');
const reviewStatus = ref('');
const loading = ref(false);

const reviewVisible = ref(false);
const saving = ref(false);
const target = ref(null);
const reviewForm = reactive({ reviewStatus: 1, reviewRemark: '' });

function formatTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('zh-CN', { hour12: false });
}

function edibleTag(type) {
  if (type === 1) return { label: '可食用', type: 'success' };
  if (type === 2) return { label: '有毒', type: 'danger' };
  return { label: '待确认', type: 'warning' };
}

function reviewTag(status) {
  if (status === 1) return { label: '审核通过', type: 'success' };
  if (status === 2) return { label: '审核驳回', type: 'danger' };
  return { label: '待审核', type: 'warning' };
}

async function load() {
  loading.value = true;
  try {
    const data = await http.get('/admin/records', {
      params: {
        page: page.value,
        size: size.value,
        keyword: keyword.value.trim() || undefined,
        userId: userId.value || undefined,
        reviewStatus: reviewStatus.value === '' || reviewStatus.value == null
          ? undefined
          : reviewStatus.value,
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
  keyword.value = '';
  userId.value = '';
  reviewStatus.value = '';
  reload();
}

function openReview(row) {
  target.value = row;
  reviewForm.reviewStatus = row.reviewStatus === 0 ? 1 : row.reviewStatus;
  reviewForm.reviewRemark = row.reviewRemark || '';
  reviewVisible.value = true;
}

async function submitReview() {
  if (!target.value) return;
  saving.value = true;
  try {
    await http.put(`/admin/records/${target.value.recordId}/review`, {
      reviewStatus: reviewForm.reviewStatus,
      reviewRemark: reviewForm.reviewRemark.trim() || null,
    });
    ElMessage.success('审核结果已保存');
    reviewVisible.value = false;
    load();
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>
