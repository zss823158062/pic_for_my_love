<template>
  <el-container style="height: 100vh">
    <el-aside width="200px" style="background: #304156">
      <div style="color: #fff; text-align: center; padding: 20px 10px; font-size: 16px; border-bottom: 1px solid rgba(255,255,255,0.1)">
        📖 回忆录管理
      </div>
      <el-menu :default-active="activeMenu" background-color="#304156" text-color="#bfcbd9" active-text-color="#409EFF" @select="onMenuSelect">
        <el-menu-item index="chapters"><el-icon><Folder /></el-icon><span>章节管理</span></el-menu-item>
        <el-menu-item index="photos"><el-icon><Picture /></el-icon><span>照片管理</span></el-menu-item>
        <el-menu-item index="music"><el-icon><Headset /></el-icon><span>音乐管理</span></el-menu-item>
      </el-menu>
    </el-aside>
    <el-main style="background: #f0f2f5; padding: 20px; overflow-y: auto">
      <ChapterManager v-if="activeMenu === 'chapters'" />
      <PhotoManager v-if="activeMenu === 'photos'" />
      <MusicManager v-if="activeMenu === 'music'" />
    </el-main>
  </el-container>
</template>

<script setup>
import { ref } from 'vue';
import { Folder, Picture, Headset } from '@element-plus/icons-vue';
import ChapterManager from './views/ChapterManager.vue';
import PhotoManager from './views/PhotoManager.vue';
import MusicManager from './views/MusicManager.vue';

const activeMenu = ref('chapters');
const onMenuSelect = (index) => { activeMenu.value = index; };
</script>

<style>
body { margin: 0; font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif; }
</style>
