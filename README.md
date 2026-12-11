# Học Pinyin – Web app học từ vựng tiếng Trung

Ứng dụng học từ vựng tiếng Trung theo phương pháp **pinyin**, giao diện tiếng Việt.

- **Học**: flashcard chữ Hán to, pinyin, nghĩa; phát âm (giọng zh-CN); animation thứ tự nét viết. Chọn mức hỗ trợ: hiện hết / ẩn pinyin / ẩn nghĩa / chỉ chữ Hán.
- **Luyện tập**: 3 kiểu – nhìn **nghĩa**, nhìn **chữ Hán**, hoặc chỉ **nghe** → gõ pinyin → Enter. Sai thanh điệu thì báo rõ “đúng âm, sai thanh ở âm tiết nào”.
- **Ôn tập**: tự ưu tiên các từ hay sai hoặc lâu chưa ôn.
- **Phát âm**: luyện nghe thanh điệu theo cặp (thống kê mẫu thanh hay nhầm), bảng pinyin bấm để nghe 4 thanh với chữ ví dụ.
- **Tô màu thanh điệu** cho pinyin và chữ Hán: 1 đỏ · 2 cam · 3 xanh lá · 4 xanh dương · nhẹ xám (tắt được trong Cài đặt).
- **Nhập từ vựng**: kéo thả file `.xlsx`/`.csv` hoặc dán link Google Sheets. App tự nhận diện cột, tự sinh pinyin còn thiếu, có bước xem trước để sửa.
- Đăng nhập bằng email (magic link) hoặc Google, đồng bộ nhiều thiết bị qua Supabase. **Dùng được khi mất mạng**, có mạng lại thì tự đồng bộ.
- Cài lên màn hình chính điện thoại (PWA).

Công nghệ: React + TypeScript + Vite, Tailwind CSS, Supabase, SheetJS, pinyin-pro, hanzi-writer, vite-plugin-pwa.

---

## Hướng dẫn cài đặt từng bước (cho người mới)

Bạn cần: một tài khoản [GitHub](https://github.com), [Supabase](https://supabase.com) và [Vercel](https://vercel.com) (đều miễn phí), và cài [Node.js](https://nodejs.org) bản 20 trở lên (chọn bản "LTS").

### Bước 1. Tạo project Supabase

1. Vào <https://supabase.com/dashboard> → **New project**. Đặt tên (vd `hoc-pinyin`), đặt mật khẩu database (lưu lại), chọn Region gần bạn (vd *Southeast Asia (Singapore)*) → **Create new project**. Đợi 1–2 phút.
2. **Chạy file SQL tạo bảng:**
   - Menu trái → **SQL Editor** → **New query**.
   - Mở file [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql) trong project này, copy **toàn bộ** nội dung, dán vào ô soạn thảo → bấm **Run**.
   - Thấy dòng *Success. No rows returned* là xong. Kiểm tra: menu **Table Editor** sẽ có bảng `words` (có biểu tượng khiên = đã bật Row Level Security).
3. **Bật đăng nhập bằng email (magic link):**
   - Menu **Authentication** → **Sign In / Providers** → mục **Email**: đảm bảo đang bật (*Enabled*). Mặc định đã bật sẵn.
   - Lưu ý: gói miễn phí giới hạn số email gửi mỗi giờ (vài email). Đủ dùng cá nhân; nếu cần nhiều hơn hãy cấu hình SMTP riêng trong *Authentication → Emails → SMTP Settings*.
4. **Bật đăng nhập bằng Google (tuỳ chọn – có thể bỏ qua, app vẫn đăng nhập bằng email):**
   1. Vào <https://console.cloud.google.com> → tạo một project mới (hoặc chọn project có sẵn).
   2. Vào **APIs & Services → OAuth consent screen** (hoặc *Google Auth Platform*): chọn *External*, điền tên app, email hỗ trợ → lưu. Ở phần *Audience / Test users* bấm **Publish app** (hoặc thêm email của bạn vào danh sách test users).
   3. Vào **APIs & Services → Credentials → Create credentials → OAuth client ID** → loại *Web application*.
   4. Mục **Authorized redirect URIs** điền: `https://<project-ref>.supabase.co/auth/v1/callback` (lấy đúng link này trong Supabase: *Authentication → Sign In / Providers → Google*, ô **Callback URL**).
   5. Bấm **Create**, copy **Client ID** và **Client secret**.
   6. Quay lại Supabase → *Authentication → Sign In / Providers → Google* → bật **Enable**, dán Client ID và Client secret → **Save**.
   7. Thêm biến môi trường `VITE_ENABLE_GOOGLE_LOGIN=true` (trong `.env` và trên Vercel) để hiện nút **“Đăng nhập bằng Google”**. Mặc định nút này bị ẩn.
5. **Lấy URL và anon key:**
   - Bấm nút **Connect** ở đầu trang project (hoặc *Project Settings → API / Data API*).
   - Copy **Project URL** (dạng `https://abcxyz.supabase.co`) và **anon public key** (chuỗi dài bắt đầu bằng `eyJ...`, hoặc *publishable key* `sb_publishable_...`).
   - ⚠️ Chỉ dùng khoá **anon/publishable**. Tuyệt đối **không** dùng `service_role`/secret key trong app.

### Bước 2. Chạy thử trên máy

Mở Terminal (macOS/Linux) hoặc PowerShell (Windows) tại thư mục project:

```bash
cp .env.example .env
```

(Trên Windows có thể copy file bằng tay: nhân bản `.env.example` và đổi tên thành `.env`.)

Mở file `.env` và điền 2 giá trị lấy ở Bước 1.5:

```
VITE_SUPABASE_URL=https://abcxyz.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

Cài thư viện và chạy:

```bash
npm install && npm run dev
```

Mở trình duyệt vào <http://localhost:5173>.

> Chưa điền `.env` vẫn chạy được: bấm **“Dùng thử không cần đăng nhập”** — dữ liệu khi đó chỉ lưu trên trình duyệt. Sau khi đăng nhập, vào **Cài đặt** để chuyển các từ đã tạo ở chế độ khách vào tài khoản.

Để đăng nhập chạy được ở máy, trong Supabase vào **Authentication → URL Configuration** → **Redirect URLs** → thêm `http://localhost:5173/**`.

Các lệnh khác:

```bash
npm test          # chạy unit test (Vitest)
npm run build     # build bản production vào thư mục dist/
npm run preview   # xem thử bản build (có PWA/offline)
```

### Bước 3. Đưa code lên GitHub và deploy lên Vercel

1. Tạo repository mới trên GitHub (vd `hoc-pinyin`, để *Private* cũng được), **không** tick tạo README.
2. Trong thư mục project chạy (thay `<ten-ban>`):

   ```bash
   git init
   git add .
   git commit -m "Khởi tạo app Học Pinyin"
   git branch -M main
   git remote add origin https://github.com/<ten-ban>/hoc-pinyin.git
   git push -u origin main
   ```

   File `.env` đã nằm trong `.gitignore` nên khoá của bạn **không** bị đưa lên GitHub.
3. Vào <https://vercel.com/new> → đăng nhập bằng GitHub → **Import** repository `hoc-pinyin`.
4. Vercel tự nhận ra Vite (Build Command `npm run build`, Output Directory `dist`). Mở mục **Environment Variables**, thêm:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = anon key
   - (tuỳ chọn) `VITE_ENABLE_GOOGLE_LOGIN` = `true` nếu đã bật đăng nhập Google ở Bước 1.4
5. Bấm **Deploy**. Xong sẽ có domain dạng `https://hoc-pinyin-xxxx.vercel.app`.

> Nếu sửa biến môi trường sau khi đã deploy, cần vào *Deployments → … → Redeploy* để áp dụng (biến `VITE_*` được gắn vào lúc build).

### Bước 4. Cấu hình Redirect URL trong Supabase cho domain Vercel

Nếu bỏ qua bước này, bấm link trong email hoặc đăng nhập Google sẽ quay về `localhost` hoặc báo lỗi.

1. Supabase → **Authentication → URL Configuration**.
2. **Site URL**: điền domain Vercel, vd `https://hoc-pinyin-xxxx.vercel.app`.
3. **Redirect URLs** → **Add URL**, thêm:
   - `https://hoc-pinyin-xxxx.vercel.app/**`
   - `http://localhost:5173/**` (để chạy ở máy)
   - (tuỳ chọn) `https://*-<ten-team-vercel>.vercel.app/**` cho các bản preview của Vercel.
4. **Save**. Thử đăng nhập lại trên domain Vercel.

### Cài lên màn hình chính điện thoại

- **Android (Chrome)**: mở trang → menu ⋮ → **Thêm vào màn hình chính** / **Cài đặt ứng dụng**.
- **iPhone (Safari)**: mở trang → nút Chia sẻ → **Thêm vào MH chính**.

---

## Sử dụng

### File từ vựng

Vào **Từ vựng → Nhập file**, bấm **“Tải file mẫu”** để có file `.xlsx` mẫu. Các cột:

| Hán tự | Pinyin | Nghĩa tiếng Việt | Bài học |
|---|---|---|---|
| 你好 | nǐ hǎo | xin chào | Bài 1 |
| 谢谢 | xie4 xie5 | cảm ơn | Bài 1 |
| 老师 | *(để trống – tự sinh)* | giáo viên | Bài 1 |

- Tên cột viết khác vẫn nhận ra: “Hán tự / hanzi / chữ Hán / 汉字”, “Pinyin / phiên âm”, “Nghĩa / tiếng Việt / meaning”, “Bài / bài học / lesson”… Không nhận ra thì chọn cột bằng dropdown.
- Pinyin để trống → tự sinh bằng `pinyin-pro`; **chữ đa âm được tô vàng** để bạn kiểm tra (vd 行: xíng/háng).
- Pinyin kiểu số (`ni3 hao3`, `lv4`) → tự chuyển sang dạng dấu (`nǐ hǎo`, `lǜ`).
- Dòng thiếu dữ liệu tô **đỏ**; từ đã có trong danh sách được đánh dấu để chọn **Bỏ qua** hoặc **Ghi đè** (giữ nguyên thống kê đúng/sai).

### Google Sheets

1. Mở bảng tính → **Chia sẻ** → *Quyền truy cập chung*: **Bất kỳ ai có đường liên kết** – vai trò **Người xem**.
2. Copy link trên thanh địa chỉ (nên mở đúng tab sheet cần lấy, link sẽ có `#gid=...`) → dán vào trang **Từ vựng → Nhập file**.
3. App tải dữ liệu qua endpoint `gviz/tq?tqx=out:csv`. Nếu Google cho phép tải cả file, app sẽ hiện danh sách sheet để chọn; nếu không, bạn có thể gõ tên tab để tải sheet khác.
4. Nếu báo lỗi quyền truy cập: kiểm tra lại bước 1, hoặc vào *Tệp → Tải xuống → Microsoft Excel (.xlsx)* rồi kéo thả file vào app.

### Không có bộ gõ tiếng Trung (bàn phím tiếng Anh)?

Ô **Hán tự** (khi thêm/sửa từ và trong bảng xem trước lúc nhập file) có sẵn bộ gõ pinyin:

1. Gõ pinyin ngay vào ô, ví dụ `nihao`, `ni3hao3`, `lvse`, `xi'an`.
2. Danh sách gợi ý hiện ra (từ phổ biến xếp trước). Bấm vào chữ cần chọn, hoặc dùng `↑` `↓` rồi `Space`/`Enter`.
3. Gõ dài như `woaizhongguo` thì chọn lần lượt từng phần cho tới khi hết chữ Latin.
4. `Esc` xoá phần pinyin đang gõ. Gõ thêm số thanh điệu (`ma3`) để lọc chính xác hơn.

Pinyin sẽ tự điền theo chữ Hán đã chọn. Nếu máy đã có bộ gõ tiếng Trung thì cứ gõ như bình thường.

Từ điển của bộ gõ (`src/data/ime-dict.txt`, khoảng 54.000 mục) được tạo từ danh sách tần suất từ của [jieba](https://github.com/fxsjy/jieba) (giấy phép MIT, © 2013 Sun Junyi). Pinyin của từ điển được sinh bằng pinyin-pro. Tạo lại bằng:

```bash
curl -L -o /tmp/jieba-dict.txt https://raw.githubusercontent.com/fxsjy/jieba/master/jieba/dict.txt
node scripts/build-ime-dict.mjs /tmp/jieba-dict.txt
```

### Luyện tập – phím tắt

| Phím | Tác dụng |
|---|---|
| `Enter` | Kiểm tra / sang dòng tiếp theo |
| `Shift + Enter` | Nghe lại (hữu ích ở kiểu luyện *Nghe → Pinyin*) |
| `Ctrl + Enter` (`⌘ + Enter`) | Xem đáp án (tính là sai) |
| `↑` `↓` | Di chuyển giữa các dòng |
| `Alt + V` | Xem nét viết của từ đã trả lời |

Quy tắc chấm pinyin:

- Chấp nhận `ni3hao3`, `ni3 hao3`, `nǐhǎo`, `nǐ hǎo`; không phân biệt hoa/thường; bỏ qua khoảng trắng và dấu `'`.
- `v` và `u:` được hiểu là `ü` (`lv4` = `lǜ`).
- Thanh nhẹ: ghi `5`, `0` hoặc không ghi đều được (`xie4xie5` = `xie4xie` = `xièxie`).
- **Cài đặt → “Bắt buộc đúng thanh điệu”**: tắt thì chỉ so phần chữ cái (`nihao` = `nǐ hǎo`).
- Nếu ô pinyin trong dữ liệu có nhiều cách đọc ngăn bởi `/` (vd `yī / yí`), gõ cách nào cũng đúng.

Khi đúng chữ cái nhưng sai thanh, app báo cụ thể âm tiết sai thanh (hoặc nhắc nếu bạn quên gõ thanh). Khi tắt “Bắt buộc đúng thanh điệu”, câu trả lời vẫn được tính đúng nhưng có dòng lưu ý thanh điệu.

Kiểu luyện *Nghe → Pinyin* và trang *Phát âm* cần giọng đọc tiếng Trung của máy (Web Speech API). Nếu máy chưa có, app sẽ hiện hướng dẫn cài thêm giọng đọc cho Windows/Android/iPhone.

### Luyện nghe thanh điệu

Trang **Phát âm → Luyện nghe thanh điệu**: nghe một từ, bấm (hoặc gõ phím `1`–`5`, `5` = thanh nhẹ) thanh của từng âm tiết. Nguồn từ có thể là từ vựng của bạn hoặc ~4.000 từ thông dụng. App thống kê độ chính xác theo mẫu thanh (vd `3+4`); bật **“Chỉ luyện mẫu thanh yếu”** để tập trung vào các cặp đúng dưới 80%. Chấm theo thanh viết trong pinyin (không tính biến điệu như 3+3 → 2+3).

Thống kê: mỗi từ được tính **đúng** nếu trả lời đúng ngay lần đầu, ngược lại tính **sai**. Trang *Ôn tập* ưu tiên từ có tỉ lệ sai cao và lâu chưa ôn.

---

## Cấu trúc code

```
src/
  lib/
    pinyin.ts          # chuyển số → dấu, so khớp pinyin, sinh pinyin, chữ đa âm
    tones.ts           # tách âm tiết + thanh điệu, phản hồi sai thanh, màu thanh
    ime.ts             # bộ gõ pinyin → chữ Hán
    importer.ts        # đọc xlsx/csv, nhận diện cột, tạo dòng xem trước, file mẫu
    googleSheets.ts    # chuyển link Google Sheets → CSV (gviz), xử lý lỗi quyền
    words.ts           # bài học, xáo trộn, điểm ưu tiên ôn tập, xuất Excel
    speech.ts          # phát âm Web Speech API (zh-CN)
    supabase.ts        # khởi tạo Supabase client
  storage/
    repository.ts      # LỚP LƯU TRỮ: mọi đọc/ghi dữ liệu, cache offline, đồng bộ
    localCache.ts      # cache localStorage + hàng đợi thay đổi
    types.ts
  contexts/            # Auth, Words (bọc repository), Settings
  components/          # PracticeSession, HanziStroke, WordForm, Layout…
  pages/               # Học, Luyện tập, Ôn tập, Từ vựng, Nhập, Cài đặt, Đăng nhập
supabase/migrations/001_init.sql   # bảng words + RLS + hàm cộng dồn thống kê
```

### Đồng bộ & offline

- Mọi thay đổi được ghi ngay vào `localStorage` rồi đưa vào **hàng đợi**; có mạng thì đẩy lên Supabase, sau đó tải lại toàn bộ danh sách.
- App tự đồng bộ khi mở, khi có mạng lại, khi quay lại tab/app và mỗi phút một lần (để thấy thay đổi từ thiết bị khác). Bấm vào trạng thái ở góc trên bên phải để đồng bộ ngay.
- Mở app ở nhiều tab cùng trình duyệt: các tab tự nạp lại dữ liệu của nhau, không ghi đè lên nhau.
- ID từ vựng được tạo ở máy (UUID) nên thêm từ khi offline vẫn được.
- Thống kê đúng/sai gửi dạng **cộng thêm** qua hàm `apply_word_stats`, nên luyện trên 2 thiết bị (kể cả offline) rồi đồng bộ cũng không ghi đè lẫn nhau.
- Sửa nội dung cùng một từ trên 2 thiết bị: bản đồng bộ sau cùng sẽ thắng.
- Bảng có thêm cột `updated_at` (tự cập nhật) ngoài các cột yêu cầu, tiện cho việc theo dõi.
- Dữ liệu nét viết của hanzi-writer tải từ CDN jsdelivr lần đầu, sau đó được service worker lưu lại để xem offline.

### Ghi chú về SheetJS

Gói `xlsx` trên npm dừng ở bản 0.18.5. SheetJS phát hành bản mới trên CDN riêng; nếu muốn dùng bản mới nhất:

```bash
npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
```

## Kiểm thử

```bash
npm test
```

Có test cho: so khớp pinyin (`src/lib/pinyin.test.ts`), đọc file & nhận diện cột (`src/lib/importer.test.ts`), bộ gõ pinyin (`src/lib/ime.test.ts`), lớp lưu trữ/đồng bộ offline (`src/storage/repository.test.ts`).

`src/storage/repository.integration.test.ts` chạy lớp đồng bộ với `supabase-js` thật trên Postgres + PostgREST đã chạy file migration. Các kịch bản gồm: 2 thiết bị cùng tài khoản, luyện offline, RLS giữa 2 tài khoản, hơn 1000 từ. Test này mặc định bị bỏ qua; muốn chạy thì đặt `SUPABASE_TEST_URL` và `SUPABASE_TEST_JWT_SECRET` (xem đầu file).
