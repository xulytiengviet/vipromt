# Tiếng Việt và Sigil

[Mở trình biên dịch](https://xulytiengviet.github.io/vipromt/) · [Đọc gói AI](https://xulytiengviet.github.io/vipromt/#nhan-goi)

## Chạy một lượt

1. Nhập yêu cầu bằng tiếng Việt. Khung bên dưới hiển thị CVNSS4.0, còn khung mã cho phép chuyển giữa Sigil và gói LLM.
2. Chọn **Biên dịch**. Với các mẫu số học, trình duyệt chạy nhân Sigil đã biên dịch sang WebAssembly, đối chiếu kết quả với ViPromt IR, tạo phản hồi VP1! rồi giải mã về tiếng Việt.
3. Với câu hỏi mở, chọn **Chuyển cho AI**. Sao chép lời nhắn vào ChatGPT đã bật plugin ViPromt IR. Dán đúng dòng VP1! nhận được vào **Dán phản hồi**. Nếu công cụ mới chưa xuất hiện trong phiên cũ, mở cuộc trò chuyện mới có chọn plugin.
4. Nếu agent không có MCP, mở **Nhận gói** để đọc VP1? và nhập câu trả lời bằng tiếng Việt. Bấm **Tạo gói trả lời** rồi chuyển kết quả về cửa sổ gửi.

| Yêu cầu | Kết quả |
| --- | --- |
| Tính tổng của 27 và 15 | Tổng là 42. |
| 12 nhân với 3 | Kết quả là 36. |
| Tính tổng bình phương của 3, 4 và 5. | Tổng bình phương là 50. |
| Tích vô hướng của [1,-1,0,1] và [4,3,7,-2] | Tích vô hướng là -1. |
| Tìm số nhỏ nhất trong dãy [4, 2, -8] | Số nhỏ nhất là -8. |
| Tính trung bình cộng của 3 và 4 | Trung bình cộng là 3,5. |
| Viết một đoạn văn về rừng ngập mặn | Chuyển cho một LLM |

Mẫu số học nhận số nguyên i32 và tối đa 1.024 phần tử trong mỗi dãy. Dùng ngoặc vuông để tránh nhầm dấu phẩy thập phân với dấu ngăn cách. Chế độ trung bình tính tổng i32 rồi chia ở lớp hiển thị. Khi vượt phạm vi, trang dừng phép tính và cho phép chuyển câu hỏi sang LLM. Không suy diễn phép tính từ các con số xuất hiện trong văn bản tự do.

## Kết nối máy chủ khi cần tự động trả lời

**Kết nối LLM** nhận URL đầy đủ của endpoint Chat Completions và tên mô hình do người dùng chọn. Có thể dùng HTTPS hoặc HTTP trên localhost, 127.0.0.1 hay [::1]. Máy chủ cần cho phép CORS từ nguồn trang. Không chèn khóa API vào URL, mã nguồn hoặc trình duyệt. Nếu cần xác thực, hãy cấu hình ở máy chủ trung gian tin cậy của bạn.

Chỉ bấm **Gửi tới LLM** khi bạn đồng ý chia sẻ văn bản gốc và gói yêu cầu với máy chủ đã cấu hình. Trình duyệt không gửi cookie hay tự chuyển hướng. Mô hình nhận yêu cầu trả lời tiếng Việt, kèm câu hỏi đã giải mã. Với câu trả lời dạng văn bản, trang bọc nó vào VP1! và đọc lại. Với gói phản hồi, trang đối chiếu mã yêu cầu trước khi hiện kết quả. Máy chủ có thể trả ngôn ngữ khác nếu mô hình không làm theo chỉ dẫn. Đóng tab sẽ xóa cấu hình tại trang.

## Giao thức VP1

Một thông điệp là dòng UTF-8 bắt đầu bằng `VP1?` cho yêu cầu hoặc `VP1!` cho phản hồi, theo sau là mảng JSON dạng gọn.

```text
VP1?["1234567890","Tihj togq 27 val 15"]
VP1!["1234567890","Togq lal 42."]
```

- Phần tử 0 là 10 chữ số hex viết thường. Phản hồi giữ nguyên mã yêu cầu. Mã này chỉ để ghép hai thông điệp, không xác thực danh tính.
- Phần tử 1 là CVSS từ bộ chuyển đổi [CVNSS4.0 công khai](https://github.com/xulytiengviet/CVNSS4.0/blob/f20c1df6258a892e1761caea4b887dd68cff8938/assets/cvnss-converter.js) theo [giấy phép MIT](../vendor/cvnss/LICENSE). SHA-256 `8137cdf0949444f5e7cec215befc9391d768701c9dafc5f93adcf3d0e58ba708`.
- Phần tử 2 có thể vắng mặt. Nếu chuyển ngược khác nguyên văn thì thêm mảng phẳng gồm các cặp chỉ số và phần chữ gốc. Chỉ số bắt đầu bằng 0, tính theo từng cụm liên tiếp chữ cái và dấu Unicode hoặc cụm ký tự khác, kể cả dấu cách. Nếu cách tách cụm thay đổi, phần tử này giữ nguyên văn. Khi đọc, SDK dựng lại văn bản rồi mã hóa lần nữa để kiểm tra dạng chuẩn.
- 8.192 đơn vị UTF-16 cho mỗi văn bản, tối đa 65.536 byte mỗi gói. Gói có thể dài hơn văn bản đầu vào. Không dùng dữ liệu bí mật. Bản thân CVSS có cách đọc mơ hồ, nên cần truyền toàn bộ gói để khôi phục đúng.
- Hai phía tự lưu gói. Trang không lưu nội dung vào localStorage. Sau khi tải lại, **Nhận gói** vẫn giải mã được VP1! nhưng không có yêu cầu ban đầu để đối chiếu. **Dán phản hồi** trong trang đang mở kiểm tra mã và chiều của thông điệp.

## Công cụ MCP và SDK

Công cụ `vipromt_vi` chạy độc lập với công cụ tính toán `vipromt`. Máy chủ xử lý thông điệp, còn mô hình tạo câu trả lời. Công cụ dùng cùng quy tắc VP1 bằng JavaScript và không chạy mã từ người gửi.

| Đối số | Đầu ra |
| --- | --- |
| `text` | Gói yêu cầu VP1? |
| `packet` | JSON gồm kind, id và vi |
| `packet` là yêu cầu cùng `text` trả lời | Gói phản hồi VP1! |
| Thêm `sigil: true` | Chương trình Sigil đầy đủ |

```js
import {vietnamese, sigilMessage} from './ir/vi/node.mjs'
const vi = await vietnamese()
const question = vi.request('Tính tổng của 27 và 15')
const code = sigilMessage(question.wire)
const local = vi.solve(code)
console.log(vi.receive(question.wire, local.wire)) // Tổng là 42.
const prompt = vi.request('Giới thiệu Bến Tre.')
const peer = vi.read(prompt.wire)
const remote = vi.reply(prompt.wire, 'Bến Tre nổi tiếng với những vườn dừa.')
console.log(peer.text, vi.receive(prompt.wire, remote.wire))
```

## Kiểm tra với Sigil gốc

Tệp tải về là chương trình Sigil in đúng gói VP1 qua hàm chuẩn `println`. Văn bản nằm trong chuỗi đã thoát ký tự. Việc biên dịch chương trình không tự tạo câu trả lời cho câu hỏi mở. Khi nhập tệp, trang chỉ chấp nhận đúng mẫu do SDK xuất, không thực thi lệnh lạ.

Trên Linux, từ thư mục gốc sau khi cài Rust và LLVM 18 theo [CI](../../.github/workflows/vi-sigil.yml), chạy các lệnh sau.

```sh
bash ir/sigil/build.sh /tmp/vipromt.wasm
cmp /tmp/vipromt.wasm ir/sigil/vipromt.wasm
bash ir/sigil/native-test.sh
SC=compiler/target/release/sigil-compiler
"$SC" --lib stdlib/units -o lib/release/sigil-stdlib.lib
"$SC" yeu-cau.sigil --link lib/release/sigil-stdlib.lib --native-lib lib/release/sigil_runtime.lib -o yeu-cau
./yeu-cau
```

[vp-frame.beh](../sigil/kernels/vp-frame.beh) đóng khung UTF-8. [vp-step.beh](../sigil/kernels/vp-step.beh) thực hiện cộng, trừ, nhân, min và max. [vp_ir.rs](../../compiler/examples/vp_ir.rs) dùng thư viện trình biên dịch gốc xuất LLVM IR cho hai hàm đã kiểm tra. [bridge.c](../sigil/bridge.c) cung cấp bộ đệm cố định và giao diện WebAssembly không yêu cầu nhập hàm bên ngoài. Không nạp toàn bộ Rust/LLVM xuống trình duyệt.

Chạy trang cục bộ bằng `python3 -m http.server 8000` ở thư mục gốc, mở [localhost](http://localhost:8000/) và dùng một trình duyệt có WebAssembly. Lệnh kiểm tra SDK là `cd ir && npm test`.
