<template>
  <div>
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px">
      <h2 style="margin: 0">章节管理</h2>
      <el-button type="primary" @click="openDialog()">新建章节</el-button>
    </div>

    <el-table :data="chapters" border stripe>
      <el-table-column prop="sort_order" label="排序" width="70" align="center" />
      <el-table-column prop="title" label="标题" min-width="150" />
      <el-table-column prop="subtitle" label="副标题" min-width="150" />
      <el-table-column prop="photo_date" label="日期" width="120" />
      <el-table-column prop="location" label="地点" width="120" />
      <el-table-column prop="mood" label="心情" min-width="150" show-overflow-tooltip />
      <el-table-column label="封面色" width="100" align="center">
        <template #default="{ row }">
          <div :style="{ width: '30px', height: '30px', borderRadius: '4px', background: row.cover_color, margin: '0 auto', border: '1px solid #ddd' }"></div>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="200" align="center">
        <template #default="{ row, $index }">
          <el-button size="small" :disabled="$index === 0" @click="move(row, 'up')">↑</el-button>
          <el-button size="small" :disabled="$index === chapters.length - 1" @click="move(row, 'down')">↓</el-button>
          <el-button size="small" type="primary" @click="openDialog(row)">编辑</el-button>
          <el-button size="small" type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialogVisible" :title="form.id ? '编辑章节' : '新建章节'" width="500px">
      <el-form :model="form" label-width="80px">
        <el-form-item label="标题"><el-input v-model="form.title" placeholder="如：初见" /></el-form-item>
        <el-form-item label="副标题"><el-input v-model="form.subtitle" placeholder="如：2023年的夏天" /></el-form-item>
        <el-form-item label="日期"><el-date-picker v-model="form.photo_date" type="date" value-format="YYYY-MM-DD" placeholder="拍摄日期" style="width: 100%" /></el-form-item>
        <el-form-item label="地点"><el-input v-model="form.location" placeholder="如：校园樱花道" /></el-form-item>
        <el-form-item label="心情"><el-input v-model="form.mood" type="textarea" :rows="3" placeholder="那一刻的心情..." /></el-form-item>
        <el-form-item label="封面颜色"><el-color-picker v-model="form.cover_color" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api/index.js';

const chapters = ref([]);
const dialogVisible = ref(false);
const form = ref({ id: null, title: '', subtitle: '', cover_color: '#f4e8d8', cover_image: '', photo_date: '', location: '', mood: '', sort_order: 0 });

async function load() {
  const { data } = await api.get('/chapters');
  chapters.value = data;
}

function openDialog(row) {
  if (row) {
    form.value = { ...row };
  } else {
    form.value = { id: null, title: '', subtitle: '', cover_color: '#f4e8d8', cover_image: '', photo_date: '', location: '', mood: '', sort_order: 0 };
  }
  dialogVisible.value = true;
}

async function save() {
  try {
    if (form.value.id) {
      await api.put(`/chapters/${form.value.id}`, form.value);
    } else {
      await api.post('/chapters', form.value);
    }
    ElMessage.success('保存成功');
    dialogVisible.value = false;
    await load();
  } catch (e) {
    ElMessage.error('保存失败: ' + (e.response?.data?.error || e.message));
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm('删除章节将同时删除该章节下所有照片，确定？', '确认删除', { type: 'warning' });
    await api.delete(`/chapters/${row.id}`);
    ElMessage.success('已删除');
    await load();
  } catch {}
}

async function move(row, dir) {
  const idx = chapters.value.findIndex(c => c.id === row.id);
  const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
  const ids = chapters.value.map(c => c.id);
  [ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]];
  await api.put('/chapters/reorder', { ids });
  await load();
}

onMounted(load);
</script>
