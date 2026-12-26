const DB_NAME = "sakura-reader";
const STORE = "books";
const SETTINGS_KEY = "sakura-reader-settings";
const LAST_BOOK_KEY = "sakura-reader-last-book";

const SITES = [
  { name: "小説を読もう", home: "https://yomou.syosetu.com/", search: (q) => `https://yomou.syosetu.com/search.php?word=${encodeURIComponent(q)}` },
  { name: "カクヨム", home: "https://kakuyomu.jp/", search: (q) => `https://kakuyomu.jp/search?q=${encodeURIComponent(q)}` },
  { name: "ハーメルン", home: "https://syosetu.org/", search: (q) => `https://syosetu.org/?mode=search&word=${encodeURIComponent(q)}` },
  { name: "野いちご", home: "https://www.no-ichigo.jp/", search: (q) => `https://www.no-ichigo.jp/search/?q=${encodeURIComponent(q)}` },
  { name: "ベリーズカフェ", home: "https://www.berrys-cafe.jp/", search: (q) => `https://www.berrys-cafe.jp/search/?q=${encodeURIComponent(q)}` },
  { name: "アルファポリス", home: "https://www.alphapolis.co.jp/", search: (q) => `https://www.alphapolis.co.jp/search?query=${encodeURIComponent(q)}` },
  { name: "エブリスタ", home: "https://estar.jp/", search: (q) => `https://estar.jp/search?word=${encodeURIComponent(q)}` },
  { name: "FC2小説", home: "https://novel.fc2.com/", search: (q) => `https://novel.fc2.com/search/?q=${encodeURIComponent(q)}` },
  { name: "アカツキ", home: "https://www.akatsuki-novels.com/", search: (q) => `https://www.akatsuki-novels.com/search?q=${encodeURIComponent(q)}` },
  { name: "青空文庫", home: "https://www.aozora.gr.jp/", search: (q) => `https://www.aozora.gr.jp/index_pages/person_all.html` },
  { name: "ノベルピア", home: "https://novelpia.jp/", search: (q) => `https://novelpia.jp/search?word=${encodeURIComponent(q)}` }
];

const sampleBook = {
  id: "sample-sakura-station", title: "桜色の小さな駅", author: "試作サンプル",
  sourceName: "リーダー内サンプル", sourceUrl: "", tags: ["サンプル"], addedAt: Date.now(),
  currentChapter: 0, currentPage: 0, bookmarks: [], hasUpdate: false,
  chapters: [
    { title: "第一話　雨上がりのホーム", body: "雨上がりの駅は、濡れた石畳に夕日の色を映していた。\n\nミオは小さな鞄を抱え、電車が来るはずの線路をじっと見つめていた。今日からしばらく、この町で暮らす。知らない場所なのに、桜の香りだけは子どものころの記憶に似ていた。\n\n「お待たせしました」\n\n振り返ると、駅員が温かいお茶の入った紙コップを差し出していた。ミオは驚いて、それから少しだけ笑った。\n\n新しい生活は、思っていたより優しく始まるのかもしれない。" },
    { title: "第二話　丘の上の家", body: "丘の上の家は、窓いっぱいに夕空を映していた。\n\n台所には古い木のテーブルがあり、その上には小さな花瓶と、手書きのメモが置かれていた。冷蔵庫には野菜と卵、棚には米と味噌がある。\n\nミオは袖をまくり、まずは味噌汁を作ることにした。鍋から湯気が立つと、空っぽだった家に少しずつ生活の匂いが戻ってくる。\n\n窓の外では、遠くの電車が小さく光って過ぎていった。" },
    { title: "第三話　明日の地図", body: "翌朝、ミオは町の地図を広げた。\n\nパン屋、図書館、川沿いの散歩道。今日行く場所に小さな丸を付けると、知らない町が少しだけ自分のものになった気がした。\n\n鞄に本と水筒を入れ、玄関の鍵を閉める。桜の花びらが風に乗って、ミオの前をくるくると回った。\n\n「行ってきます」\n\n誰に言うでもなくつぶやいて、ミオは丘を下り始めた。" }
  ]
};

let books = [];
let currentBook = null;
let activeTag = "すべて";
let deferredInstallPrompt = null;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function dbAction(mode, action) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = action(tx.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}
const getAllBooks = () => dbAction("readonly", (s) => s.getAll());
const saveBook = (book) => dbAction("readwrite", (s) => s.put(book));
const deleteBookDb = (id) => dbAction("readwrite", (s) => s.delete(id));

function loadSettings() {
  const defaults = { fontSize: 18, lineHeight: "1.9", theme: "sakura", writing: "horizontal", fontFamily: "gothic", letterSpacing: "0", margin: "22", mode: "page", chrome: "show" };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") }; } catch { return defaults; }
}
function applySettings(settings) {
  const root = document.documentElement.style;
  root.setProperty("--font-size", `${settings.fontSize}px`);
  root.setProperty("--line-height", settings.lineHeight);
  root.setProperty("--letter-spacing", `${settings.letterSpacing}em`);
  root.setProperty("--reader-margin", `${settings.margin}px`);
  root.setProperty("--reader-font", settings.fontFamily === "mincho" ? '"Hiragino Mincho ProN","Yu Mincho",serif' : '-apple-system,BlinkMacSystemFont,"Hiragino Sans",sans-serif');
  document.body.dataset.theme = settings.theme;
  $("#fontSizeLabel").textContent = `${settings.fontSize}px`;
  for (const [id, key] of [["#lineHeightSelect","lineHeight"],["#themeSelect","theme"],["#writingSelect","writing"],["#fontFamilySelect","fontFamily"],["#letterSpacingSelect","letterSpacing"],["#marginSelect","margin"],["#modeSelect","mode"],["#chromeSelect","chrome"]]) $(id).value = settings[key];
  $("#readerBody").classList.toggle("vertical", settings.writing === "vertical");
  $("#readerView").classList.toggle("hide-chrome", settings.chrome === "hide");
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  if (currentBook) renderReader(false);
}
function showView(viewId) {
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === viewId));
  $$("#bottomNav button").forEach((b) => b.classList.toggle("active", b.dataset.go === viewId));
  $("#bottomNav").classList.toggle("hidden", viewId === "readerView");
  $("#subtitle").textContent = { shelfView: "本棚", libraryView: "文庫", settingsView: "設定", readerView: "読書中" }[viewId] || "";
  window.scrollTo({ top: 0, behavior: "instant" });
}
function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add("hidden"), 3200);
}
const escapeHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

function sortedBooks(list) {
  const mode = $("#sortSelect").value;
  return [...list].sort((a, b) => {
    if (mode === "title") return a.title.localeCompare(b.title, "ja");
    if (mode === "added") return (b.addedAt || 0) - (a.addedAt || 0);
    if (mode === "progress") return ((b.currentChapter || 0) / Math.max(b.chapters.length,1)) - ((a.currentChapter || 0) / Math.max(a.chapters.length,1));
    return (b.lastOpenedAt || b.addedAt || 0) - (a.lastOpenedAt || a.addedAt || 0);
  });
}
function renderShelf() {
  const query = $("#shelfSearch").value.trim().toLowerCase();
  const tags = ["すべて", ...new Set(books.flatMap((b) => b.tags || []))];
  if (!tags.includes(activeTag)) activeTag = "すべて";
  $("#tagFilters").innerHTML = tags.map((tag) => `<button class="chip ${tag === activeTag ? "active" : ""}" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`).join("");
  $$("#tagFilters [data-tag]").forEach((b) => b.addEventListener("click", () => { activeTag = b.dataset.tag; renderShelf(); }));

  const visible = sortedBooks(books.filter((book) => {
    const haystack = `${book.title} ${book.author || ""} ${book.sourceName || ""} ${(book.tags || []).join(" ")}`.toLowerCase();
    return (!query || haystack.includes(query)) && (activeTag === "すべて" || (book.tags || []).includes(activeTag));
  }));
  $("#bookCount").textContent = `${visible.length} / ${books.length}作品`;
  $("#emptyShelf").classList.toggle("hidden", books.length > 0);

  const lastBook = books.find((b) => b.id === localStorage.getItem(LAST_BOOK_KEY)) || sortedBooks(books)[0];
  const card = $("#continueCard");
  if (lastBook) {
    const ch = Math.min(lastBook.currentChapter || 0, lastBook.chapters.length - 1);
    const meta = lastBook.metadataOnly ? `${escapeHtml(lastBook.sourceName || "元サイト")} ・ ${lastBook.episodes ? `全${lastBook.episodes}話` : "作品情報"}` : `${escapeHtml(lastBook.chapters[ch]?.title || "")} ・ ${ch + 1} / ${lastBook.chapters.length}話`;
    card.innerHTML = `<p>${lastBook.metadataOnly ? "本棚の作品" : "続きから読む"}</p><h2>${escapeHtml(lastBook.title)}${lastBook.hasUpdate ? '<span class="update-badge">更新</span>' : ""}</h2><div class="meta">${meta}</div><button class="primary" data-open-book="${escapeHtml(lastBook.id)}">${lastBook.metadataOnly ? "作品情報を開く" : "続きを開く"}</button>`;
    card.classList.remove("hidden");
  } else card.classList.add("hidden");

  $("#bookList").innerHTML = visible.map((book) => {
    const ch = Math.min(book.currentChapter || 0, Math.max(book.chapters.length - 1, 0));
    return `<div class="book-wrap">
      <button class="book-card" data-open-book="${escapeHtml(book.id)}">
        <span class="book-cover">${escapeHtml(book.title.slice(0,1) || "本")}</span>
        <span><h3>${escapeHtml(book.title)}${book.hasUpdate ? '<span class="update-badge">更新</span>' : ""}</h3>
        <p>${escapeHtml(book.author || "作者未設定")} ・ ${escapeHtml(book.sourceName || "端末内")}${(book.tags || []).length ? ` ・ ${escapeHtml(book.tags.join(" / "))}` : ""}</p>
        <p class="progress">${book.metadataOnly ? `${book.episodes ? `全${book.episodes}話` : "作品情報"} ・ <span class="saved-badge">本棚に追加済み</span>` : `${ch + 1} / ${book.chapters.length}話 ・ <span class="saved-badge">保存済み</span>`}</p></span>
        <span class="chevron">›</span>
      </button>
      <div class="book-actions">
        <button class="mini-button" data-tag-book="${escapeHtml(book.id)}">タグ</button>
        <button class="mini-button" data-update-book="${escapeHtml(book.id)}">更新確認</button>
        <button class="mini-button" data-delete-book="${escapeHtml(book.id)}">削除</button>
      </div>
    </div>`;
  }).join("");

  $$("[data-open-book]").forEach((b) => b.addEventListener("click", () => openBook(b.dataset.openBook)));
  $$("[data-tag-book]").forEach((b) => b.addEventListener("click", () => editTags(b.dataset.tagBook)));
  $$("[data-delete-book]").forEach((b) => b.addEventListener("click", () => removeBook(b.dataset.deleteBook)));
  $$("[data-update-book]").forEach((b) => b.addEventListener("click", () => checkUpdate(b.dataset.updateBook)));
}
async function editTags(id) {
  const book = books.find((b) => b.id === id);
  if (!book) return;
  const value = prompt("タグをカンマ区切りで入力", (book.tags || []).join(", "));
  if (value === null) return;
  book.tags = value.split(/[,、]/).map((s) => s.trim()).filter(Boolean);
  await saveBook(book);
  renderShelf();
}
async function removeBook(id) {
  const book = books.find((b) => b.id === id);
  if (!book || !confirm(`「${book.title}」を本棚から削除しますか？`)) return;
  books = books.filter((b) => b.id !== id);
  await deleteBookDb(id);
  renderShelf();
  toast("削除しました");
}
async function checkUpdate(id) {
  const book = books.find((b) => b.id === id);
  if (!book) return;
  if (!book.packUrl) return toast("この作品は更新確認先が未設定です");
  try {
    const data = await (await fetch(book.packUrl, { credentials: "omit" })).json();
    const incoming = normalizeBook(Array.isArray(data) ? data[0] : data);
    if (incoming.chapters.length > book.chapters.length) {
      book.chapters = incoming.chapters;
      book.hasUpdate = true;
      await saveBook(book);
      renderShelf();
      toast("新しい話を追加しました");
    } else toast("更新はありませんでした");
  } catch (e) { toast(`更新確認できませんでした：${e.message}`); }
}

function chapterPages(chapter) {
  const settings = loadSettings();
  if (settings.mode === "scroll") return [chapter.body];
  const limit = Math.max(420, Math.round(1150 - settings.fontSize * 24));
  const paragraphs = chapter.body.split(/\n{2,}/);
  const pages = [];
  let buffer = "";
  for (const paragraph of paragraphs) {
    if (buffer && buffer.length + paragraph.length > limit) { pages.push(buffer.trim()); buffer = ""; }
    if (paragraph.length > limit) {
      if (buffer.trim()) pages.push(buffer.trim());
      for (let i = 0; i < paragraph.length; i += limit) pages.push(paragraph.slice(i, i + limit));
      buffer = "";
    } else buffer += `${paragraph}\n\n`;
  }
  if (buffer.trim()) pages.push(buffer.trim());
  return pages.length ? pages : [chapter.body];
}
async function openBook(id, chapterIndex = null, pageIndex = null) {
  currentBook = books.find((b) => b.id === id);
  if (!currentBook) return;
  if (chapterIndex !== null) currentBook.currentChapter = chapterIndex;
  if (pageIndex !== null) currentBook.currentPage = pageIndex;
  currentBook.currentChapter = Math.max(0, Math.min(currentBook.currentChapter || 0, currentBook.chapters.length - 1));
  currentBook.hasUpdate = false;
  currentBook.lastOpenedAt = Date.now();
  localStorage.setItem(LAST_BOOK_KEY, currentBook.id);
  await saveBook(currentBook);
  renderReader();
  showView("readerView");
}
function renderReader(scrollTop = true) {
  if (!currentBook) return;
  const settings = loadSettings();
  const frame = $("#sourceFrame");
  const useFrame = Boolean(currentBook.metadataOnly && currentBook.sourceUrl);
  frame.classList.toggle("hidden", !useFrame);
  $("#readerArticle").classList.toggle("hidden", useFrame);
  $("#tapPrev").classList.toggle("hidden", useFrame);
  $("#tapNext").classList.toggle("hidden", useFrame);
  $("#readerChromeBottom").classList.toggle("hidden", useFrame);
  $("#bookmarkButton").classList.toggle("hidden", useFrame);
  $("#lookupButton").classList.toggle("hidden", useFrame);
  $("#tocButton").classList.toggle("hidden", useFrame);
  if (useFrame) {
    if (frame.dataset.bookId !== currentBook.id) {
      frame.dataset.bookId = currentBook.id;
      frame.src = currentBook.sourceUrl;
    }
    if (scrollTop) window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  const index = currentBook.currentChapter || 0;
  const chapter = currentBook.chapters[index];
  const pages = chapterPages(chapter);
  currentBook.currentPage = Math.max(0, Math.min(currentBook.currentPage || 0, pages.length - 1));
  $("#readerBookTitle").textContent = currentBook.title;
  $("#readerChapterTitle").textContent = chapter.title;
  $("#readerBody").classList.toggle("vertical", settings.writing === "vertical");
  $("#readerBody").innerHTML = pages[currentBook.currentPage].split(/\n{2,}/).map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`).join("");
  const sourceButton = $("#sourceReadButton");
  sourceButton.classList.toggle("hidden", !currentBook.metadataOnly);
  sourceButton.textContent = `${currentBook.sourceName || "元サイト"}で読む`;
  $("#readerProgress").textContent = settings.mode === "page" ? `${index + 1} / ${currentBook.chapters.length}話 ・ ${currentBook.currentPage + 1} / ${pages.length}ページ` : `${index + 1} / ${currentBook.chapters.length}話`;
  const atStart = index === 0 && currentBook.currentPage === 0;
  const atEnd = index >= currentBook.chapters.length - 1 && currentBook.currentPage >= pages.length - 1;
  $("#prevButton").style.opacity = atStart ? ".45" : "1";
  $("#nextButton").style.opacity = atEnd ? ".45" : "1";
  if (scrollTop) window.scrollTo({ top: 0, behavior: "instant" });
}
async function move(delta) {
  if (!currentBook) return;
  const chapter = currentBook.chapters[currentBook.currentChapter || 0];
  const pages = chapterPages(chapter);
  let page = (currentBook.currentPage || 0) + delta;
  let chapterIndex = currentBook.currentChapter || 0;
  if (page >= pages.length) {
    if (chapterIndex >= currentBook.chapters.length - 1) return;
    chapterIndex += 1; page = 0;
  } else if (page < 0) {
    if (chapterIndex <= 0) return;
    chapterIndex -= 1;
    page = chapterPages(currentBook.chapters[chapterIndex]).length - 1;
  }
  currentBook.currentChapter = chapterIndex;
  currentBook.currentPage = page;
  currentBook.lastOpenedAt = Date.now();
  await saveBook(currentBook);
  renderReader();
}
function renderToc() {
  if (!currentBook) return;
  const bookmarks = currentBook.bookmarks || [];
  $("#bookmarkList").innerHTML = bookmarks.length ? `<p class="hint">しおり</p>` + bookmarks.map((bm, i) => `<button data-bookmark="${i}">しおり：${escapeHtml(currentBook.chapters[bm.chapter]?.title || "")} ${bm.page + 1}ページ</button>`).join("") : "";
  $("#tocList").innerHTML = currentBook.chapters.map((chapter, i) => `<button data-chapter="${i}" class="${i === currentBook.currentChapter ? "current" : ""}">${escapeHtml(chapter.title)}</button>`).join("");
  $$("#tocList [data-chapter]").forEach((b) => b.addEventListener("click", async () => { $("#tocSheet").classList.add("hidden"); await openBook(currentBook.id, Number(b.dataset.chapter), 0); }));
  $$("#bookmarkList [data-bookmark]").forEach((b) => b.addEventListener("click", async () => { const bm = bookmarks[Number(b.dataset.bookmark)]; $("#tocSheet").classList.add("hidden"); await openBook(currentBook.id, bm.chapter, bm.page); }));
}

function normalizeBook(input, fallbackTitle = "無題") {
  let chapters = (Array.isArray(input.chapters) ? input.chapters : [])
    .map((chapter, i) => ({ title: String(chapter.title || `第${i + 1}話`), body: String(chapter.body || chapter.text || "").trim() }))
    .filter((chapter) => chapter.body);
  const sourceUrl = String(input.sourceUrl || input.url || "");
  const metadataOnly = !chapters.length && Boolean(sourceUrl);
  if (!chapters.length && !sourceUrl) throw new Error("本文が入っていません");
  const details = {
    genre: String(input.genre || ""), episodes: Number(input.episodes) || null,
    charCount: Number(input.charCount) || null, rating: String(input.rating || ""),
    lastUpdated: String(input.lastUpdated || ""), completion: String(input.completion || "")
  };
  if (metadataOnly) {
    const lines = [
      details.genre && `ジャンル：${details.genre}`,
      details.completion && `状態：${details.completion}`,
      details.episodes && `話数：全${details.episodes}話`,
      details.charCount && `文字数：${details.charCount.toLocaleString("ja-JP")}文字`,
      details.rating && `評価：${details.rating}`,
      details.lastUpdated && `最終更新：${details.lastUpdated}`,
      Array.isArray(input.tags) && input.tags.length && `タグ：${input.tags.join(" / ")}`,
      "本文は、上の「元サイト」から読めます。"
    ].filter(Boolean);
    chapters = [{ title: "作品情報", body: lines.join("\n\n") }];
  }
  return {
    id: String(input.id || `book-${Date.now()}-${Math.random().toString(36).slice(2,8)}`),
    title: String(input.title || fallbackTitle), author: String(input.author || ""),
    sourceName: String(input.sourceName || input.source || "作品パック"),
    sourceUrl, packUrl: String(input.packUrl || ""),
    tags: Array.isArray(input.tags) ? input.tags.map(String) : [],
    ...details, metadataOnly,
    addedAt: Date.now(), lastOpenedAt: Date.now(), currentChapter: 0, currentPage: 0,
    bookmarks: [], hasUpdate: false, chapters
  };
}
function textToBook(text, filename) {
  const title = filename.replace(/\.[^.]+$/, "") || "テキスト作品";
  const heading = /^\s*(第[0-9０-９一二三四五六七八九十百千]+[話章節].*|[0-9０-９]+[．.、]\s*.+|プロローグ|エピローグ|序章|終章)\s*$/;
  const chapters = [];
  let current = { title: "本文", lines: [] };
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (heading.test(line) && current.lines.join("").trim()) { chapters.push(current); current = { title: line.trim(), lines: [] }; }
    else if (heading.test(line)) current.title = line.trim();
    else current.lines.push(line);
  }
  chapters.push(current);
  return normalizeBook({ title, sourceName: "テキスト取り込み", chapters: chapters.map((c) => ({ title: c.title, body: c.lines.join("\n").trim() })) }, title);
}
async function unzipEntries(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const entries = new Map();
  let offset = 0;
  const decoder = new TextDecoder();
  while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const method = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const name = decoder.decode(bytes.slice(offset + 30, offset + 30 + nameLength));
    const dataStart = offset + 30 + nameLength + extraLength;
    const compressed = bytes.slice(dataStart, dataStart + compressedSize);
    let data;
    if (method === 0) data = compressed;
    else if (method === 8) {
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    } else throw new Error("対応していないEPUB圧縮形式です");
    entries.set(name, data);
    offset = dataStart + compressedSize;
  }
  return entries;
}
function decodeEntities(text) {
  const area = document.createElement("textarea");
  area.innerHTML = text;
  return area.value;
}
async function epubToBook(file) {
  const entries = await unzipEntries(await file.arrayBuffer());
  const decoder = new TextDecoder();
  const container = decoder.decode(entries.get("META-INF/container.xml") || new Uint8Array());
  const opfPath = container.match(/full-path="([^"]+)"/)?.[1];
  if (!opfPath || !entries.has(opfPath)) throw new Error("EPUBの目次を読めませんでした");
  const opf = decoder.decode(entries.get(opfPath));
  const base = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";
  const title = decodeEntities(opf.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/)?.[1]?.replace(/<[^>]+>/g, "") || file.name.replace(/\.epub$/i, ""));
  const author = decodeEntities(opf.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/)?.[1]?.replace(/<[^>]+>/g, "") || "");
  const manifest = new Map([...opf.matchAll(/<item[^>]+id="([^"]+)"[^>]+href="([^"]+)"[^>]*>/g)].map((m) => [m[1], m[2]]));
  const spine = [...opf.matchAll(/<itemref[^>]+idref="([^"]+)"/g)].map((m) => manifest.get(m[1])).filter(Boolean);
  const chapters = [];
  for (const href of spine) {
    const path = decodeURIComponent(base + href.split("#")[0]);
    const data = entries.get(path) || entries.get(href);
    if (!data) continue;
    const html = decoder.decode(data);
    const heading = decodeEntities(html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/)?.[1]?.replace(/<[^>]+>/g, "") || `第${chapters.length + 1}章`).trim();
    const body = decodeEntities(html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<\/(p|div|h[1-6]|li)>/gi, "\n\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, ""))
      .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (body) chapters.push({ title: heading, body });
  }
  return normalizeBook({ title, author, sourceName: "EPUB取り込み", chapters }, title);
}
async function addBook(book, openAfterAdd = true) {
  const duplicate = books.find((b) => b.id === book.id || (book.sourceUrl && b.sourceUrl === book.sourceUrl) || (b.title === book.title && b.author === book.author));
  if (duplicate) {
    const merged = { ...duplicate, ...book, id: duplicate.id, currentChapter: duplicate.currentChapter || 0, currentPage: duplicate.currentPage || 0, bookmarks: duplicate.bookmarks || [], tags: [...new Set([...(duplicate.tags || []), ...(book.tags || [])])] };
    books[books.indexOf(duplicate)] = merged;
    await saveBook(merged);
    renderShelf();
    toast(`「${book.title}」は本棚にあったので更新しました`);
    if (openAfterAdd) await openBook(merged.id);
    return merged;
  }
  books.push(book);
  await saveBook(book);
  renderShelf();
  toast(`「${book.title}」を本棚に追加しました`);
  if (openAfterAdd) await openBook(book.id, 0, 0);
  return book;
}
async function importFile(file) {
  if (file.name.toLowerCase().endsWith(".epub")) return addBook(await epubToBook(file));
  const text = await file.text();
  if (file.name.toLowerCase().endsWith(".json")) {
    const data = JSON.parse(text);
    for (const item of (Array.isArray(data) ? data : [data])) await addBook(normalizeBook(item, file.name), false);
    showView("shelfView");
  } else await addBook(textToBook(text, file.name));
}
async function importPackUrl(url) {
  const response = await fetch(url, { credentials: "omit" });
  if (!response.ok) throw new Error(`取得できませんでした（${response.status}）`);
  const data = await response.json();
  for (const item of (Array.isArray(data) ? data : [data])) await addBook(normalizeBook({ ...item, packUrl: item.packUrl || url }), false);
  showView("shelfView");
}
async function syncInbox() {
  if (!navigator.onLine) return;
  try {
    const response = await fetch(`inbox.json?ts=${Date.now()}`, { cache: "no-store", credentials: "omit" });
    if (!response.ok) return;
    const data = await response.json();
    const items = Array.isArray(data) ? data : (Array.isArray(data.books) ? data.books : []);
    let added = 0;
    for (const item of items) {
      const incoming = normalizeBook(item);
      const existing = books.find((b) => b.id === incoming.id || (incoming.sourceUrl && b.sourceUrl === incoming.sourceUrl));
      if (existing) {
        const keepChapters = existing.metadataOnly ? incoming.chapters : existing.chapters;
        Object.assign(existing, incoming, {
          chapters: keepChapters,
          metadataOnly: existing.metadataOnly ? incoming.metadataOnly : false,
          addedAt: existing.addedAt || incoming.addedAt,
          lastOpenedAt: existing.lastOpenedAt || 0,
          currentChapter: existing.currentChapter || 0,
          currentPage: existing.currentPage || 0,
          bookmarks: existing.bookmarks || [],
          tags: [...new Set([...(existing.tags || []), ...(incoming.tags || [])])]
        });
        await saveBook(existing);
      } else {
        incoming.lastOpenedAt = 0;
        books.push(incoming);
        await saveBook(incoming);
        added += 1;
      }
    }
    if (items.length) renderShelf();
    if (added) toast(`候補${added}作品を本棚に追加しました`);
  } catch (e) {
    console.warn("候補の自動同期に失敗しました", e);
  }
}
function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}
async function handleDeepLink() {
  const params = new URLSearchParams(location.search);
  if (!params.get("pack") && !params.get("add")) return;
  history.replaceState({}, "", location.pathname);
  try {
    if (params.get("pack")) await importPackUrl(params.get("pack"));
    if (params.get("add")) {
      const data = JSON.parse(decodeBase64Url(params.get("add")));
      for (const item of (Array.isArray(data) ? data : [data])) await addBook(normalizeBook(item), false);
      showView("shelfView");
    }
  } catch (e) { toast(`追加できませんでした：${e.message}`); }
}
function renderLibrary() {
  $("#siteSelect").innerHTML = `<option value="all">全サイト</option>` + SITES.map((site, i) => `<option value="${i}">${site.name}</option>`).join("");
  $("#siteGrid").innerHTML = SITES.map((site, i) => `<button data-site="${i}">${site.name}</button>`).join("");
  $$("#siteGrid [data-site]").forEach((b) => b.addEventListener("click", () => window.open(SITES[Number(b.dataset.site)].home, "_blank", "noopener")));
}
function updateNetworkStatus() {
  const el = $("#networkStatus");
  el.textContent = navigator.onLine ? "オンライン" : "オフライン";
  el.classList.toggle("offline", !navigator.onLine);
}
async function updateStorageInfo() {
  if (!navigator.storage?.estimate) return $("#storageInfo").textContent = "保存容量を確認できません。";
  const estimate = await navigator.storage.estimate();
  const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
  $("#storageInfo").textContent = `使用量 約${((estimate.usage || 0) / 1048576).toFixed(1)}MB ・ ${persisted ? "端末に残りやすい設定です" : "通常保存です"}`;
}
async function init() {
  applySettings(loadSettings());
  renderLibrary();
  books = await getAllBooks();
  if (!books.length) { books = [sampleBook]; await saveBook(sampleBook); }
  renderShelf();
  updateNetworkStatus();
  updateStorageInfo();
  await syncInbox();
  await handleDeepLink();
  if ("serviceWorker" in navigator) {
    try { const reg = await navigator.serviceWorker.register("sw.js"); await reg.update(); } catch (e) { console.warn(e); }
  }
}

$$("[data-go]").forEach((b) => b.addEventListener("click", () => showView(b.dataset.go)));
$("#shelfSearch").addEventListener("input", renderShelf);
$("#sortSelect").addEventListener("change", renderShelf);
$("#backButton").addEventListener("click", () => { renderShelf(); showView("shelfView"); });
$("#prevButton").addEventListener("click", () => move(-1));
$("#nextButton").addEventListener("click", () => move(1));
$("#tapPrev").addEventListener("click", () => { if (loadSettings().mode === "page") move(loadSettings().writing === "vertical" ? 1 : -1); });
$("#tapNext").addEventListener("click", () => { if (loadSettings().mode === "page") move(loadSettings().writing === "vertical" ? -1 : 1); });
let touchX = null;
$("#readerStage").addEventListener("touchstart", (e) => { touchX = e.changedTouches[0].clientX; }, { passive: true });
$("#readerStage").addEventListener("touchend", (e) => {
  if (touchX === null || loadSettings().mode !== "page") return;
  const dx = e.changedTouches[0].clientX - touchX;
  if (Math.abs(dx) > 55) move(dx < 0 ? 1 : -1);
  touchX = null;
}, { passive: true });
$("#tocButton").addEventListener("click", () => { renderToc(); $("#tocSheet").classList.remove("hidden"); });
$("#closeTocButton").addEventListener("click", () => $("#tocSheet").classList.add("hidden"));
$("#tocSheet").addEventListener("click", (e) => { if (e.target.id === "tocSheet") $("#tocSheet").classList.add("hidden"); });
$("#bookmarkButton").addEventListener("click", async () => {
  if (!currentBook) return;
  currentBook.bookmarks = currentBook.bookmarks || [];
  currentBook.bookmarks.push({ chapter: currentBook.currentChapter || 0, page: currentBook.currentPage || 0, createdAt: Date.now() });
  await saveBook(currentBook);
  toast("しおりを付けました");
});
$("#lookupButton").addEventListener("click", () => {
  const selected = String(window.getSelection?.() || "").trim();
  const query = selected || prompt("調べる言葉を入力");
  if (query) window.open(`https://www.google.com/search?q=${encodeURIComponent(query + " 意味")}`, "_blank", "noopener");
});
$("#sourceReadButton").addEventListener("click", () => {
  if (currentBook?.sourceUrl) window.open(currentBook.sourceUrl, "_blank", "noopener");
});
$("#originalButton").addEventListener("click", () => {
  if (currentBook?.sourceUrl) window.open(currentBook.sourceUrl, "_blank", "noopener");
  else toast("元サイトのURLが未設定です");
});
$("#librarySearchButton").addEventListener("click", () => {
  const q = $("#librarySearch").value.trim();
  if (!q) return toast("作品名や作者名を入れてください");
  const value = $("#siteSelect").value;
  if (value === "all") window.open(`https://www.google.com/search?q=${encodeURIComponent(q + " 小説")}`, "_blank", "noopener");
  else window.open(SITES[Number(value)].search(q), "_blank", "noopener");
});
$("#fileInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try { await importFile(file); } catch (err) { toast(`取り込めませんでした：${err.message}`); }
  e.target.value = "";
});
$("#addPackButton").addEventListener("click", async () => {
  const url = $("#packUrl").value.trim();
  if (!url) return toast("作品パックのURLを入れてください");
  try { await importPackUrl(url); $("#packUrl").value = ""; } catch (e) { toast(`追加できませんでした：${e.message}`); }
});
$("#fontMinus").addEventListener("click", () => { const s = loadSettings(); s.fontSize = Math.max(14, s.fontSize - 1); applySettings(s); });
$("#fontPlus").addEventListener("click", () => { const s = loadSettings(); s.fontSize = Math.min(28, s.fontSize + 1); applySettings(s); });
for (const [id, key] of [["#lineHeightSelect","lineHeight"],["#themeSelect","theme"],["#writingSelect","writing"],["#fontFamilySelect","fontFamily"],["#letterSpacingSelect","letterSpacing"],["#marginSelect","margin"],["#modeSelect","mode"],["#chromeSelect","chrome"]]) {
  $(id).addEventListener("change", (e) => { const s = loadSettings(); s[key] = e.target.value; applySettings(s); });
}
$("#persistButton").addEventListener("click", async () => {
  if (!navigator.storage?.persist) return toast("このブラウザでは設定できません");
  toast(await navigator.storage.persist() ? "端末に残りやすくしました" : "ブラウザ側で許可されませんでした");
  updateStorageInfo();
});
$("#exportButton").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), settings: loadSettings(), books }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "sakura-reader-backup.json";
  a.click();
  URL.revokeObjectURL(a.href);
});
$("#backupInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.books)) throw new Error("バックアップ形式が違います");
    books = data.books;
    for (const book of books) await saveBook(book);
    if (data.settings) applySettings({ ...loadSettings(), ...data.settings });
    renderShelf();
    toast("バックアップを復元しました");
  } catch (err) { toast(`復元できませんでした：${err.message}`); }
  e.target.value = "";
});
window.addEventListener("online", updateNetworkStatus);
window.addEventListener("offline", updateNetworkStatus);
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstallPrompt = e; $("#installButton").classList.remove("hidden"); });
$("#installButton").addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  $("#installButton").classList.add("hidden");
});
init().catch((e) => { console.error(e); toast("起動できませんでした"); });
