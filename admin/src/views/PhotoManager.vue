<template>
  <div>
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px">
      <h2 style="margin: 0">照片管理</h2>
      <div style="display: flex; gap: 12px; align-items: center">
        <el-select v-model="currentChapter" placeholder="选择章节" style="width: 200px" @change="loadPhotos">
          <el-option v-for="ch in chapters" :key="ch.id" :label="ch.title" :value="ch.id" />
        </el-select>
        <el-upload
          :action="uploadUrl"
          :data="{ chapter_id: currentChapter }"
          name="photos"
          multiple
          :show-file-list="false"
          :on-success="onUploadSuccess"
          :on-error="onUploadError"
          :before-upload="beforeUpload"
          :disabled="!currentChapter"
          accept="image/*"
        >
          <el-button type="primary" :disabled="!currentChapter">上传照片</el-button>
        </el-upload>
      </div>
    </div>

    <el-alert v-if="!currentChapter" title="请先选择一个章节" type="info" :closable="false" style="margin-bottom: 20px" />

    <div v-if="currentChapter && photos.length === 0" style="text-align: center; color: #999; padding: 60px 0">
      暂无照片，点击上方按钮上传
    </div>

    <div class="photo-grid">
      <div v-for="(photo, idx) in photos" :key="photo.id" class="photo-card">
        <div class="photo-thumb">
          <img :src="photo.thumbnail ? `/uploads/thumbnails/${photo.thumbnail}` : `/uploads/photos/${photo.filename}`" :alt="photo.original_name" />
          <div class="photo-overlay">
            <el-button size="small" circle @click="openEdit(photo)"><el-icon><Edit /></el-icon></el-button>
            <el-button size="small" circle type="danger" @click="remove(photo)"><el-icon><Delete /></el-icon></el-button>
          </div>
        </div>
        <div class="photo-card-info">
          <div class="photo-card-name" :title="photo.original_name">{{ photo.original_name || photo.filename }}</div>
        </div>
        <div class="photo-card-order">
          <el-button size="small" text :disabled="idx === 0" @click="movePhoto(idx, 'up')">↑</el-button>
          <el-button size="small" text :disabled="idx === photos.length - 1" @click="movePhoto(idx, 'down')">↓</el-button>
        </div>
      </div>
    </div>

    <el-dialog v-model="editVisible" title="编辑照片信息" width="500px">
      <el-form :model="editForm" label-width="80px">
        <el-form-item label="所属章节">
          <el-select v-model="editForm.chapter_id" style="width: 100%">
            <el-option v-for="ch in chapters" :key="ch.id" :label="ch.title" :value="ch.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" @click="saveEdit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Edit, Delete } from '@element-plus/icons-vue';
import api from '../api/index.js';

const chapters = ref([]);
const currentChapter = ref(null);
const photos = ref([]);
const editVisible = ref(false);
const editForm = ref({});

const uploadUrl = computed(() => '/api/photos/upload');

async function loadChapters() {
  const { data } = await api.get('/chapters');
  chapters.value = data;
  if (data.length > 0 && !currentChapter.value) {
    currentChapter.value = data[0].id;
    await loadPhotos();
  }
}

async function loadPhotos() {
  if (!currentChapter.value) { photos.value = []; return; }
  const { data } = await api.get('/photos', { params: { chapter_id: currentChapter.value } });
  photos.value = data;
}

function beforeUpload(file) {
  if (!currentChapter.value) {
    ElMessage.warning('请先选择章节');
    return false;
  }
  const isImage = file.type.startsWith('image/');
  if (!isImage) { ElMessage.error('只能上传图片文件'); return false; }
  if (file.size > 20 * 1024 * 1024) { ElMessage.error('图片不能超过 20MB'); return false; }
  return true;
}

function onUploadSuccess() {
  ElMessage.success('上传成功');
  loadPhotos();
}

function onUploadError(err) {
  ElMessage.error('上传失败: ' + (err.message || '未知错误'));
}

function openEdit(photo) {
  editForm.value = { id: photo.id, chapter_id: photo.chapter_id, sort_order: photo.sort_order };
  editVisible.value = true;
}

async function saveEdit() {
  try {
    await api.put(`/photos/${editForm.value.id}`, editForm.value);
    ElMessage.success('保存成功');
    editVisible.value = false;
    await loadPhotos();
  } catch (e) {
    ElMessage.error('保存失败');
  }
}

async function remove(photo) {
  try {
    await ElMessageBox.confirm('确定删除这张照片？', '确认', { type: 'warning' });
    await api.delete(`/photos/${photo.id}`);
    ElMessage.success('已删除');
    await loadPhotos();
  } catch {}
}

async function movePhoto(idx, dir) {
  const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
  const ids = photos.value.map(p => p.id);
  [ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]];
  await api.put('/photos/reorder', { ids });
  await loadPhotos();
}

onMounted(loadChapters);
</script>

<style scoped>
.photo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 16px;
}
.photo-card {
  background: #fff;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 1px 4px rgba(0,0,0,0.08);
  transition: box-shadow 0.2s;
}
.photo-card:hover { box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
.photo-thumb {
  position: relative;
  width: 100%;
  padding-top: 75%;
  background: #f5f5f5;
  overflow: hidden;
}
.photo-thumb img {
  position: absolute; inset: 0;
  width: 100%; height: 100%;
  object-fit: cover;
}
.photo-overlay {
  position: absolute; inset: 0;
  background: rgba(0,0,0,0.4);
  display: flex; align-items: center; justify-content: center; gap: 8px;
  opacity: 0; transition: opacity 0.2s;
}
.photo-thumb:hover .photo-overlay { opacity: 1; }
.photo-card-info { padding: 8px 10px; }
.photo-card-name {
  font-size: 13px; color: #333;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.photo-card-meta { font-size: 12px; color: #999; margin-top: 2px; }
.photo-card-order {
  display: flex; justify-content: center; gap: 4px;
  padding: 0 10px 8px;
}
</style>
