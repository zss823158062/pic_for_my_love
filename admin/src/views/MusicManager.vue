<template>
  <div>
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px">
      <h2 style="margin: 0">音乐管理</h2>
      <el-upload
        action="/api/music/upload"
        name="music"
        :show-file-list="false"
        :on-success="onUploadSuccess"
        :on-error="onUploadError"
        :before-upload="beforeUpload"
        :data="uploadData"
        accept="audio/*"
      >
        <el-button type="primary">上传音乐</el-button>
      </el-upload>
    </div>

    <div v-if="musicList.length === 0" style="text-align: center; color: #999; padding: 60px 0">
      暂无音乐，点击上方按钮上传
    </div>

    <el-table v-else :data="musicList" border stripe>
      <el-table-column prop="title" label="曲名" min-width="200" />
      <el-table-column prop="filename" label="文件" min-width="200">
        <template #default="{ row }">
          <audio :src="`/uploads/music/${row.filename}`" controls style="height: 32px; width: 100%"></audio>
        </template>
      </el-table-column>
      <el-table-column label="启用" width="80" align="center">
        <template #default="{ row }">
          <el-switch v-model="row.is_active" :active-value="1" :inactive-value="0" @change="toggleActive(row)" />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="100" align="center">
        <template #default="{ row }">
          <el-button size="small" type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup>
import { ref, onMounted, reactive } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api/index.js';

const musicList = ref([]);
const uploadData = reactive({ title: '', is_active: '1' });

async function load() {
  const { data } = await api.get('/music');
  musicList.value = data;
}

function beforeUpload(file) {
  if (!file.type.startsWith('audio/')) {
    ElMessage.error('只能上传音频文件');
    return false;
  }
  if (file.size > 50 * 1024 * 1024) {
    ElMessage.error('音频不能超过 50MB');
    return false;
  }
  uploadData.title = file.name.replace(/\.[^.]+$/, '');
  return true;
}

function onUploadSuccess() {
  ElMessage.success('上传成功');
  load();
}

function onUploadError() {
  ElMessage.error('上传失败');
}

async function toggleActive(row) {
  try {
    await api.put(`/music/${row.id}/active`, { is_active: row.is_active });
  } catch {
    ElMessage.error('操作失败');
    await load();
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm('确定删除这首音乐？', '确认', { type: 'warning' });
    await api.delete(`/music/${row.id}`);
    ElMessage.success('已删除');
    await load();
  } catch {}
}

onMounted(load);
</script>
