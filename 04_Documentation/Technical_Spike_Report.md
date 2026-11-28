# CAMUNDA 8 TECHNICAL SPIKE REPORT

**Dự án:** Camunda 8 Technical Spike – Transaction Reconciliation Exception Resolver (AI-BANK-15)  
**Phiên bản:** 0.2 | **Ngày:** 28/11/2026 | **Môi trường:** DEV / PoC | **Review:** Pending

## 1. Tổng quan và mục tiêu

Thử nghiệm BPMN executable, Human Task, User Task Assignment, Maker–Checker, Job Worker, Retry và Incident Recovery. Mục đích là đánh giá khả năng sử dụng Camunda 8 làm lớp điều phối quy trình cho pilot đối soát ngoại lệ, không xây dựng hệ thống tài chính production.

Kết quả sơ bộ: đã quan sát luồng phê duyệt/từ chối, ba service task và phân nhóm người dùng. Có bằng chứng Checker hợp lệ hoàn thành TC06 và Worker xử lý ba service task TC08. Kết quả các phép thử âm qua API, retry và incident mới cần đối chiếu bản minh chứng cuối. Không claim G1 Approval, không xác nhận production readiness.

## 2. Môi trường và thiết kế

| Thành phần | Cấu hình đã quan sát / khai báo |
|---|---|
| Runtime | Camunda 8.10.10, Docker Compose Self-Managed; log topology một broker, một partition, replication factor 1 |
| Modeling | Camunda Desktop Modeler 5.53.0, BPMN target 8.10 |
| Worker | Node.js, SDK `@camunda8/orchestration-cluster-api` ^10.1.0 theo package.json; dotenv |
| API / UI | REST localhost:8080/v2; Operate, Tasklist, Admin |
| BPMN ID | `camunda8_technical_spike` |
| Human Task | Maker (`makers`, `maker_form`); Checker (`checkers`, `checker_form`) |
| Job types | `validate-data`, `record-decision`, `save-evidence`; retries ban đầu 3 |
| Dữ liệu | EX-001 đến EX-006, dữ liệu giả lập |

```mermaid
flowchart TD
    A((Start)) --> B[Validate Data]
    B --> C[Maker Proposes Resolution]
    C --> D[Checker Reviews]
    D --> E{Approved?}
    E -->|Yes| F[Record Decision]
    F --> G[Save Evidence]
    G --> H((Completed))
    E -->|No| C
```

Gateway dùng FEEL `=approved = true` và `=approved = false`. Maker nhập proposal, reason, evidenceRef; Checker xem nội dung và gửi approved cùng checkerComment. Worker hiện chỉ mô phỏng validation, ghi quyết định và lưu evidence bằng process variables, chưa kết nối DB nghiệp vụ.

## 3. Kết quả kiểm thử và mức xác minh

Bản Excel gần nhất có thể đọc là `Test_Cases(6).xlsx`: 11 dòng được tester ghi Pass (bao gồm `pass`), Review Pending. Đây là kết quả khai báo, không đồng nghĩa với 11 phép thử đã được xác minh độc lập. Người thực hiện sau đó báo đã bổ sung ảnh TC08 và kiểm tra file tồn tại; 20 file trọng yếu đã được tìm thấy qua PowerShell. Cần dùng Excel và minh chứng thực tế mới nhất khi ký review.

| ID | Kịch bản | Instance tham chiếu | Nhận xét / bằng chứng cần đối chiếu |
|---|---|---|---|
| TC01 | Deploy BPMN + Forms | N/A | Có ảnh deploy hai form; đối chiếu ảnh deploy BPMN và form được tải đúng |
| TC02 | Start Process | `2251799813694876` | Ảnh Maker Waiting; kiểm tra dữ liệu TD01 |
| TC03 | Maker Submit | `2251799813703594` | Ảnh Checker Waiting, dữ liệu EX-001 đã chuyển tiếp |
| TC04 | Checker Approve | `2251799813703594` | Ảnh Completed, approved=true, các biến kết quả; đối chiếu danh tính |
| TC05 | Checker Reject | `2251799813704399` | Ảnh nhánh No, Maker Waiting, approved=false |
| TC06 | Maker Self-Approval | `2251799813714032` | Maker task COMPLETED bởi maker01; ảnh Checker completed by checker01 và workflow Completed. Cần xem phản hồi API 403 và trạng thái sau từ chối; ảnh giao diện self-approval từng báo thiếu |
| TC07 | Unauthorized User | `2251799813714943` | Đã lấy Maker key `2251799813714957`; cần kiểm tra ảnh từ chối cả Maker/Checker và state unchanged cùng instance |
| TC08 | Service Task | `2251799813694876` | worker-normal.log có SUCCESS cho cả ba service task; tester báo ảnh mới tồn tại. Đối chiếu Operate nếu Expected Result yêu cầu Completed |
| TC09 | Retry | `2251799813717202` | Mã từ Excel, cần đối chiếu log fail accepted 3→2 và success |
| TC10 | Incident | `2251799813717842` | Mã từ Excel, cần đối chiếu log fail accepted 3→2→1→0 và Incident |
| TC11 | Resolve Incident | `2251799813717842` | Cùng mã TC10 theo Excel; kiểm tra recovery log và Maker Waiting |

Các mã TC03/05/07/08 ở trên là tham chiếu từ ảnh hoặc log, không sao chép các mã placeholder/sai chữ số của Excel cũ. Lưu key dưới dạng Text. Nếu rerun, cập nhật tất cả evidence cùng lần thực hiện.

## 4. Cản trở và hướng xử lý

| Vấn đề đã gặp | Hướng xử lý / trạng thái |
|---|---|
| Docker/WSL, lỗi kết nối Modeler | Runtime đã có log kết nối; sau bật auth cần Basic credentials hợp lệ |
| API 400 do User Task Key trống hoặc EVD-006 | Dùng search theo processInstanceKey, lấy đúng userTaskKey; 400 không phải minh chứng authorization |
| `retryBackoff cannot be parsed` | Bản worker.js đã gửi còn `retryBackoff: 3000`; hướng sửa là bỏ tham số tùy chọn, log FAIL REQUEST và FAIL ACCEPTED sau khi await. Cần kiểm tra bản code cuối và log mới. Không claim backoff 3 giây |
| Thiếu ảnh TC08 | Log cũ đã thể hiện SUCCESS; tester báo ảnh đã lưu và Test-Path=True |
| Thiếu ảnh self-approval giao diện TC06 | Ghi rõ khoảng trống hoặc bổ sung test giao diện có task đang hoạt động; không dùng ảnh Completed thay cho negative test |

## 5. Acceptance Criteria và bàn giao

| Tiêu chí | Artifact / Evidence | Trạng thái review |
|---|---|---|
| Human task / approval cơ bản | BPMN, Maker/Checker forms; TC02–05 | Có bằng chứng chức năng; kiểm tra gói cuối |
| Assignment và Maker–Checker | TC06–07, ảnh Admin, API | Chờ đối chiếu negative tests và giới hạn dual membership |
| Worker, retry, incident | worker.js, TC08–11, bốn log | TC08 log đã quan sát; TC09–11 chờ kiểm tra bản cuối |
| Phân quyền và domain state | Authorization_and_Domain_State_Boundaries.md | Đề xuất, Pending |
| Tổng kết/rủi ro/tích hợp | Báo cáo này và bốn tài liệu đi kèm | Pending |

## 6. Kết luận và điều kiện trước khi đóng task

Khuyến nghị tiếp tục Camunda 8 làm orchestration engine có điều kiện. Backend kiểm soát policy, actor và business state; cần thiết kế idempotency, audit, evidence persistence, bảo mật và consistency. Không chuyển tiền, ghi sổ, sửa nguồn giao dịch hoặc xác nhận legal finality. PoC chưa chứng minh HA, tải, DR, bảo mật production hoặc tích hợp ngân hàng.

Trước review: kiểm tra toàn bộ Evidence Index, ảnh/API cùng task key, log retry/recovery cùng instance, ngày TC11 không trước TC10, công thức Pass Rate, code cuối và secrets; cung cấp link artifact/PR và nhận xác nhận reviewer. `npm test` trong package.json hiện là placeholder; không claim automated tests/CI xanh. Review Status giữ Pending cho đến khi có xác nhận thực tế.

## 7. Nguồn và tài liệu liên quan

- `../01_Workflow/`, `../02_Worker/`, `../03_Test_Evidence/` và `../README.md`.
- UNIT RFP CAM/CAT; SRS Workflow Requirements; SDD DV-09 (tham chiếu theo mô tả task, cần reviewer đối chiếu bản chính thức).
- Bản Excel, ảnh và log đã cung cấp trong quá trình review; bản cuối trên máy tester chưa được đọc đầy đủ.
