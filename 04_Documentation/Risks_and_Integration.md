# RISKS AND INTEGRATION

**Dự án:** Camunda 8 Technical Spike – Transaction Reconciliation Exception Resolver (AI-BANK-15)  
**Phiên bản:** 0.2 | **Ngày:** 28/11/2026 | **Môi trường:** DEV / PoC | **Review:** Pending

## 1. Nguyên tắc đánh giá

Rủi ro đánh giá định tính theo mức Cao/Trung bình/Thấp cho pilot. Mức độ và owner chính thức cần reviewer xác nhận. PoC không sử dụng dữ liệu ngân hàng thật, không thực thi tài chính hoặc khẳng định production readiness.

## 2. Risk register

| ID | Rủi ro | Mức | Kiểm soát / bước tiếp theo | Nhóm phụ trách đề xuất |
|---|---|---|---|---|
| R01 | Maker tự duyệt khi thuộc nhiều nhóm, quyền rộng hoặc API bypass | Cao | Domain guard makerId != checkerId; least privilege; test direct API và dual membership | BE/Security |
| R02 | Workflow Completed bị hiểu nhầm là ngoại lệ đã đóng hoặc tiền đã sửa | Cao | Tách domain state, financial receipt và orchestration state | BE/BA |
| R03 | Worker retry hoặc restart tạo side effect trùng | Cao | Idempotency key, unique constraint, outbox, replay test | BE |
| R04 | retryBackoff không tương thích gây HTTP 400 | Trung bình | Sửa payload theo SDK/runtime; kiểm tra FAIL ACCEPTED; pin phiên bản; test lại | BE/QA |
| R05 | Incident recovery nhầm instance hoặc không có audit | Cao | Runbook, correlation key, quyền retry hạn chế, lưu evidence trước/sau | Ops/QA |
| R06 | Evidence giả lập bị coi là hồ sơ audit bền vững | Cao | Domain DB/evidence store, checksum, version, retention, immutable audit theo policy | BE/Security |
| R07 | Secrets hoặc dữ liệu nhạy cảm trong .env, log, screenshot | Cao | .env.example, gitignore, secret management, review log/ảnh trước chia sẻ | DevOps/Security |
| R08 | Single-node runtime, chưa đo tải và phục hồi thảm họa | Cao | Thiết kế HA/backup/restore, sizing, load test, monitor; chọn runtime được hỗ trợ | DevOps |
| R09 | Thiếu reproducibility: SDK/runtime drift, npm test placeholder | Trung bình | Lockfile, môi trường clean clone, smoke test, CI và phiên bản cố định | BE/QA |
| R10 | Evidence không khớp instance/date hoặc ảnh chỉ tồn tại chưa kiểm tra | Trung bình | Excel key dạng Text, audit Evidence Index, đối chiếu API/log, reviewer sign-off | QA |
| R11 | Mọi job Validate Data bị tác động bởi FORCE_FAILURE toàn cục | Cao | Chỉ bật trong DEV cô lập, không job khác; loại bỏ/kiểm soát test flag khi pilot | BE/QA |
| R12 | License và vận hành runtime chưa được phê duyệt | Cao | Kiểm tra điều khoản, supported runtime và yêu cầu ngân hàng trước pilot | Lead/Ops |

## 3. Kiến trúc tích hợp đề xuất

```mermaid
flowchart LR
    U[Authorized Users] --> A[Application / Domain API]
    A --> D[(Domain DB)]
    A --> C[Camunda 8]
    C --> W[Job Workers]
    W --> A
    A --> E[Evidence and Audit Store]
    X[Bank authoritative exports / receipts] --> A
    C --> O[Operate / Monitoring]
```

Domain API xác thực actor, kiểm tra authorization và state, ghi audit/evidence. Camunda điều phối workflow và task; workers gọi API qua danh tính dịch vụ. Thiết kế idempotency trước tích hợp, không để worker trực tiếp chuyển tiền/ghi sổ hoặc thay dữ liệu nguồn. Nguồn ngân hàng chỉ được dùng theo phạm vi dữ liệu và policy đã duyệt.

## 4. Retry và incident

Phân loại lỗi tạm thời (network/transient) và lỗi nghiệp vụ không retry mù. Giới hạn retries, cấu hình backoff tương thích, timeout, metrics và alert. Worker chỉ ghi FAIL ACCEPTED sau phản hồi thành công; SUCCESS sau complete. Khi hết retry, kiểm tra Incident và nguyên nhân; fix rồi retry chính instance, không bỏ qua bước nghiệp vụ. TC09–11 cần đối chiếu log retest, không claim delay 3 giây nếu đã bỏ retryBackoff.

## 5. Điều kiện trước khi tích hợp pilot

- Chốt SDD và owner của authorization, state, evidence, idempotency, worker API.
- Kiểm thử actor trái quyền, API bypass, concurrent approval, duplicate job, stale proposal, recovery sau restart và audit.
- Chốt chiến lược versioning/deploy, môi trường, license, security, backup/restore và observability.
- Đảm bảo dữ liệu giả lập, không secrets; reviewer kiểm tra Excel/ảnh/log và code cuối. G1/production approval phải theo quy trình riêng, không suy ra từ Pass Rate PoC.

## 6. Rủi ro còn mở

Tại thời điểm lập tài liệu, chưa xác minh toàn bộ log mới TC09–11 và API 403 TC06–07; bản worker.js đã cung cấp vẫn còn retryBackoff dạng số. Tester báo đã hoàn thành và đủ 20 file trọng yếu; cần xác nhận phiên bản code/ảnh thực tế trước khi đóng R04/R10. Các kiểm soát domain, HA, license và CI vẫn là công việc đề xuất.
