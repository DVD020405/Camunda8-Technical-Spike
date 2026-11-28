# DEMO AND RESEARCH NOTES

**Dự án:** Camunda 8 Technical Spike – Transaction Reconciliation Exception Resolver (AI-BANK-15)  
**Phiên bản:** 0.2 | **Ngày:** 28/11/2026 | **Môi trường:** DEV / PoC | **Review:** Pending

## 1. Chuẩn bị demo

Mở Docker Desktop, PowerShell tại `F:\docker-compose-8.10` (điều chỉnh nếu lưu khác) và chạy `docker compose up -d`, `docker compose ps`. Xác nhận orchestration healthy và endpoint local hoạt động. Trong thư mục `02_Worker`, cấu hình `.env` theo README và credentials DEV; `FORCE_FAILURE=false`, chạy `npm ci` nếu cần, `node --check worker.js`, `npm start`. Không chạy nhiều worker với cấu hình khác nhau đồng thời. Dùng Modeler Self-Managed với kết nối Basic đã kiểm chứng; không ghi mật khẩu vào ảnh hoặc tài liệu.

Deploy Maker.form, Checker.form và BPMN. Mở Operate bằng admin, Tasklist bằng từng phiên maker01/checker01/viewer01; không dùng admin thay vai trò nghiệp vụ. Lưu processInstanceKey ngay khi start.

## 2. Bộ dữ liệu demo

| Test | exceptionId | testMode | approved ban đầu | FORCE_FAILURE |
|---|---|---|---|---|
| TC02–04, TC08 | EX-001 | normal | false | false |
| TC05 | EX-002 | normal | false | false |
| TC06 | EX-005 | normal | false | false |
| TC07 | EX-006 | normal | false | false |
| TC09 | EX-003 | retry | false | false |
| TC10 | EX-004 | normal | false | true |
| TC11 | Dùng lại instance TC10 | Không tạo mới | Giữ nguyên | false |

Ví dụ variables nhập trong Modeler:

```json
{
  "exceptionId": "EX-001",
  "testMode": "normal",
  "approved": false
}
```

TC01 chỉ deploy, không cần variables. TC03/04 có thể tiếp tục instance TC02 nếu cùng evidence; nếu khác, ghi mã thực tế.

## 3. Kịch bản demo theo thứ tự

| Demo | Thực hiện | Kết quả mong đợi |
|---|---|---|
| A — TC01/02 | Deploy, start EX-001; Worker validate | Maker Waiting, validated=true |
| B — TC03/04/08 | Maker claim, nhập proposal/reason/evidenceRef; Checker nhận, tích Approve, nhập comment; Complete | Nhánh Yes, ba SUCCESS, Completed |
| C — TC05 | EX-002, Maker submit, Checker bỏ tích Approve và ghi lý do | Nhánh No, Maker Waiting, approved=false |
| D — TC06 | EX-005; maker01 submit; dừng tại Checker; thử assignment/completion bằng maker01; kiểm tra state; checker01 mới approve | API từ chối quyền, state không đổi, sau đó Checker hợp lệ hoàn thành |
| E — TC07 | EX-006; Viewer thử Maker task; Maker hợp lệ submit; Viewer thử Checker task | Viewer bị từ chối, task tương ứng vẫn active, approved=false |
| F — TC09 | EX-003, retry; Worker đã sửa failJob | Fail accepted 3→2, sau đó SUCCESS và Maker Waiting |
| G — TC10/11 | EX-004, bật FORCE_FAILURE trong môi trường cô lập; sau incident tắt flag, restart worker, Retry trong Operate | Incident khi retries=0; phục hồi trên chính instance TC10 |

### Dữ liệu form mẫu

Maker: `Confirm the matching transaction.`; reason `Transaction reference and amount are consistent.`; evidenceRef `EVD-001` (thay mã tương ứng). Checker approve: `The proposal is valid. Approved by the authorized checker.`; reject: `Insufficient evidence. Please provide additional transaction evidence.`. Chỉ dữ liệu giả lập.

## 4. Kiểm thử API phân quyền

1. Dùng admin tìm user tasks qua POST `/v2/user-tasks/search`, filter theo processInstanceKey. Lấy đúng `userTaskKey` của task CREATED, không dùng exceptionId hoặc evidenceRef.
2. Xác minh actor qua GET `/v2/authentication/me`. Maker/Viewer thử POST `/v2/user-tasks/{userTaskKey}/assignment` và `/completion` với payload phù hợp, đúng tài khoản.
3. Mong đợi từ chối quyền (403 với nội dung thiếu quyền); 400/401/409 không tự chứng minh authorization. 404 cần kiểm tra tồn tại và chính sách. 204 trái quyền là Fail. Assignment API không mặc nhiên là phép thử riêng quyền CLAIM UI.
4. Admin xác nhận state, assignee và variables không đổi. Chỉ sau đó cho Checker hợp lệ thực hiện nếu cần.

TC06 instance `2251799813714032`, Maker key `2251799813714047`, Checker key `2251799813714181`. TC07 instance `2251799813714943`, Maker key `2251799813714957`. Các mã này chỉ phục vụ đối chiếu lịch sử; khi demo mới phải lấy mã mới.

## 5. Ghi nhận nghiên cứu

- Worker normal log 25/11/2026: `2251799813694876` có Validate Data, Record Decision và Save Evidence SUCCESS.
- TC06 ảnh mới cho thấy `Completed by checker01`, approved=true, workflowStatus=COMPLETED; ảnh self-approval UI từng thiếu. Kiểm tra phản hồi API gốc trước khi kết luận.
- TC07 từng gặp HTTP 400 do dùng EVD-006; lần mới đã lấy đúng Maker task key. Các ảnh API mới được tester báo có file, cần xem nội dung.
- Retry/Incident trước đây gặp HTTP 400 `retryBackoff cannot be parsed`. Đề xuất bỏ tham số và chỉ log FAIL ACCEPTED sau khi request thành công. Kiểm tra code bản cuối; không chứng minh backoff chính xác.
- TC10/11 mã mới trong Excel giống nhau `2251799813717842`; cần đối chiếu log. TC09 mã mới `2251799813717202`.
- Cấu hình candidate groups hỗ trợ phân vai; không tự đảm bảo makerId khác checkerId khi người dùng thuộc cả hai nhóm.

## 6. Evidence và review

Lưu ảnh trong `../03_Test_Evidence/Screenshots/`, log trong `../03_Test_Evidence/Worker_Logs/`. Giữ `worker-normal.log`, `worker-retry.log`, `worker-incident.log`, `worker-recovery.log`. Lưu riêng log lỗi trước sửa, không trộn với kết quả retest mà không ghi chú. Đối chiếu ID, actor, HTTP status/body, timestamp, trạng thái trước/sau, và file tương ứng trong Evidence Index.

Khi demo thực tế, ghi ngày, tester, reviewer, phiên bản BPMN/worker, mã instance và kết quả từng demo. Hiện chưa có biên bản reviewer xác nhận. Không ghi demo đã diễn ra nếu mới là kịch bản.
