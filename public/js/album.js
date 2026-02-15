(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  let pageFlip = null;
  let albumData = null;
  let pageMap = []; // 记录每页类型和数据，用于懒加载和章节跳转

  // ========== 加载数据 ==========
  async function loadAlbumData() {
    try {
      const res = await fetch('/api/album');
      albumData = await res.json();
      return albumData;
    } catch (e) {
      console.error('加载相册数据失败:', e);
      return null;
    }
  }

  // ========== 生成占位图 SVG ==========
  function placeholderSVG(text, w, h) {
    const colors = ['#e8d5c4', '#d4c5b3', '#c9b8a5', '#ddd0c0', '#e0cfc0'];
    const color = colors[Math.abs(hashCode(text)) % colors.length];
    return `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
        <rect fill="${color}" width="${w}" height="${h}"/>
        <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
              font-family="serif" font-size="16" fill="#8a7968">${escapeXml(text)}</text>
      </svg>`
    )}`;
  }

  function hashCode(s) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return h;
  }

  function escapeXml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ========== 构建页面 ==========
  function buildPages(data) {
    const container = $('#album');
    container.innerHTML = '';
    pageMap = [];

    const settings = data.settings || {};
    const title = settings.album_title || '我们的故事';
    const subtitle = settings.album_subtitle || '那些年，最美的时光';

    // 封面
    addPage(container, 'cover', createCoverPage(title, subtitle), true);

    // 各章节
    data.chapters.forEach((chapter, ci) => {
      // 章节封面
      addPage(container, 'chapter', createChapterPage(chapter, ci + 1), true, { chapterIndex: ci });

      // 照片页
      if (chapter.photos && chapter.photos.length > 0) {
        chapter.photos.forEach((photo) => {
          addPage(container, 'photo', createPhotoPage(photo), false, { photo });
        });
      }
    });

    // 尾页
    addPage(container, 'end', createEndPage(), true);
  }

  function addPage(container, type, html, isHard, extra) {
    const div = document.createElement('div');
    div.className = isHard ? 'page hard' : 'page';
    div.setAttribute('data-density', isHard ? 'hard' : 'soft');
    div.innerHTML = html;
    container.appendChild(div);
    pageMap.push({ type, element: div, ...(extra || {}) });
  }

  function createCoverPage(title, subtitle) {
    return `
      <div class="page-cover">
        <div class="cover-content">
          <h1>${escapeHtml(title)}</h1>
          <div class="cover-ornament"></div>
          <p class="subtitle">${escapeHtml(subtitle)}</p>
        </div>
      </div>`;
  }

  function createChapterPage(chapter, num) {
    const bgStyle = chapter.cover_color ? `background-color: ${chapter.cover_color};` : '';
    return `
      <div class="page-chapter" style="${bgStyle}">
        <div class="chapter-content">
          <div class="chapter-number">Chapter ${num}</div>
          <div class="chapter-divider"></div>
          <h2 class="chapter-title">${escapeHtml(chapter.title)}</h2>
          ${chapter.subtitle ? `<p class="chapter-subtitle">${escapeHtml(chapter.subtitle)}</p>` : ''}
          <div class="chapter-meta">
            ${chapter.photo_date ? `<span class="date">${escapeHtml(chapter.photo_date)}</span>` : ''}
            ${chapter.location ? `<span class="location">${escapeHtml(chapter.location)}</span>` : ''}
          </div>
          ${chapter.mood ? `<div class="chapter-mood">${escapeHtml(chapter.mood)}</div>` : ''}
        </div>
      </div>`;
  }

  function createPhotoPage(photo) {
    const src = photo.thumbnail
      ? `/uploads/thumbnails/${photo.thumbnail}`
      : placeholderSVG(photo.original_name || '照片', 400, 300);
    const fullSrc = photo.filename ? `/uploads/photos/${photo.filename}` : '';

    return `
      <div class="page-photo">
        <div class="page-inner">
          <div class="photo-frame">
            <img src="${src}" data-full="${escapeHtml(fullSrc)}" alt="${escapeHtml(photo.original_name || '')}" class="loading"
                 onload="this.classList.remove('loading')" />
          </div>
        </div>
      </div>`;
  }

  function createEndPage() {
    return `
      <div class="page-end">
        <div class="end-content">
          <div class="heart">♥</div>
          <p>未完待续...</p>
        </div>
      </div>`;
  }

  function escapeHtml(s) {
    if (!s) return '';
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  // ========== 初始化 page-flip ==========
  function initPageFlip() {
    const container = $('#album');
    const pages = container.querySelectorAll('.page');
    if (pages.length === 0) return;

    // 计算尺寸
    const style = getComputedStyle(document.documentElement);
    const pw = parseInt(style.getPropertyValue('--page-width')) || 560;
    const ph = parseInt(style.getPropertyValue('--page-height')) || 750;

    pageFlip = new St.PageFlip(container, {
      width: pw,
      height: ph,
      size: 'stretch',
      minWidth: 280,
      maxWidth: 700,
      minHeight: 400,
      maxHeight: 900,
      showCover: true,
      maxShadowOpacity: 0.4,
      mobileScrollSupport: false,
      clickEventForward: false,
      useMouseEvents: true,
      swipeDistance: 30,
      flippingTime: 800,
      usePortrait: true,
      autoSize: true,
    });

    pageFlip.loadFromHTML(pages);

    pageFlip.on('flip', (e) => {
      updatePageInfo(e.data);
      lazyLoadImages(e.data);
      updateChapterHighlight(e.data);
    });

    updatePageInfo(pageFlip.getCurrentPageIndex());
    lazyLoadImages(0);
  }

  // ========== 懒加载 ==========
  function lazyLoadImages(currentPage) {
    const range = 5;
    const start = Math.max(0, currentPage - range);
    const end = Math.min(pageMap.length - 1, currentPage + range);

    for (let i = start; i <= end; i++) {
      const page = pageMap[i];
      if (page && page.type === 'photo' && page.photo) {
        const img = page.element.querySelector('img[data-full]');
        if (img && img.dataset.full && !img._fullLoaded) {
          img._fullLoaded = true;
          const fullImg = new Image();
          fullImg.onload = () => {
            img.src = fullImg.src;
          };
          fullImg.src = img.dataset.full;
        }
      }
    }
  }

  // ========== 页码信息 ==========
  function updatePageInfo(pageIndex) {
    const total = pageMap.length;
    $('#pageInfo').textContent = `${pageIndex + 1} / ${total}`;
  }

  // ========== 章节导航 ==========
  function buildChapterNav(data) {
    const list = $('#chapterList');
    list.innerHTML = '';

    if (!data.chapters || data.chapters.length === 0) return;

    $('#chapterNav').classList.remove('hidden');

    data.chapters.forEach((chapter, ci) => {
      const li = document.createElement('li');
      li.textContent = chapter.title || `章节 ${ci + 1}`;
      li.dataset.chapterIndex = ci;
      li.addEventListener('click', () => {
        // 找到该章节在 pageMap 中的索引
        const idx = pageMap.findIndex(
          (p) => p.type === 'chapter' && p.chapterIndex === ci
        );
        if (idx >= 0 && pageFlip) {
          pageFlip.flip(idx);
        }
        // 移动端自动收起
        $('#chapterNav').classList.add('hidden');
      });
      list.appendChild(li);
    });
  }

  function updateChapterHighlight(pageIndex) {
    let currentChapter = -1;
    for (let i = pageIndex; i >= 0; i--) {
      if (pageMap[i] && pageMap[i].type === 'chapter') {
        currentChapter = pageMap[i].chapterIndex;
        break;
      }
    }
    $$('#chapterList li').forEach((li) => {
      li.classList.toggle('active', Number(li.dataset.chapterIndex) === currentChapter);
    });
  }

  // ========== 音乐播放器 ==========
  function initMusic(musicList) {
    if (!musicList || musicList.length === 0) return;

    const player = $('#musicPlayer');
    const audio = $('#bgMusic');
    const toggle = $('#musicToggle');
    const titleEl = $('#musicTitle');

    player.classList.remove('hidden');

    const track = musicList[0];
    audio.src = `/uploads/music/${track.filename}`;
    titleEl.textContent = track.title;

    let playing = false;

    toggle.addEventListener('click', () => {
      if (playing) {
        audio.pause();
        toggle.classList.remove('playing');
      } else {
        audio.play().catch(() => {});
        toggle.classList.add('playing');
      }
      playing = !playing;
    });

    // 多首音乐循环
    if (musicList.length > 1) {
      let currentIndex = 0;
      audio.addEventListener('ended', () => {
        currentIndex = (currentIndex + 1) % musicList.length;
        audio.src = `/uploads/music/${musicList[currentIndex].filename}`;
        titleEl.textContent = musicList[currentIndex].title;
        audio.play().catch(() => {});
      });
    }
  }

  // ========== 键盘控制 ==========
  function initKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (!pageFlip) return;
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        pageFlip.flipNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        pageFlip.flipPrev();
      }
    });
  }

  // ========== 控制按钮 ==========
  function initControls() {
    $('#prevBtn').addEventListener('click', () => pageFlip && pageFlip.flipPrev());
    $('#nextBtn').addEventListener('click', () => pageFlip && pageFlip.flipNext());

    $('#navToggle').addEventListener('click', () => {
      $('#chapterNav').classList.toggle('hidden');
    });
  }

  // ========== 启动 ==========
  async function init() {
    const data = await loadAlbumData();
    if (!data) {
      $('#loading').innerHTML = '<p>加载失败，请刷新重试</p>';
      return;
    }

    // 如果没有任何章节，显示空相册提示
    if (!data.chapters || data.chapters.length === 0) {
      // 创建默认的空相册展示
      albumData = data;
      albumData.chapters = [];
    }

    buildPages(data);
    initPageFlip();
    buildChapterNav(data);
    initMusic(data.music);
    initKeyboard();
    initControls();

    // 隐藏加载
    setTimeout(() => {
      $('#loading').classList.add('fade-out');
      setTimeout(() => $('#loading').style.display = 'none', 600);
    }, 500);
  }

  // DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
