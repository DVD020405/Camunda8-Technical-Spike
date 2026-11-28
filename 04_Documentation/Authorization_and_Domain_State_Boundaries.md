# AUTHORIZATION AND DOMAIN STATE BOUNDARIES

**Dự án:** Camunda 8 Technical Spike – Transaction Reconciliation Exception Resolver (AI-BANK-15)  
**Phiên bản:** 0.2 | **Ngày:** 28/11/2026 | **Môi trường:** DEV / PoC | **Review:** Pending

## 1. Hiện trạng PoC

BPMN phân Maker Task vào candidateGroups `makers`, Checker Task vào `checkers`. Các ảnh Admin cho thấy maker01 và checker01 thuộc hai nhóm riêng, role task-worker được gán cho cả hai nhóm; quyền USER_TASK theo assignee/candidateUsers/candidateGroups gồm READ, CLAIM, COMPLETE. COMPONENT tasklist ACCESS được cấp cho task-worker và viewer01. Viewer có thể vào Tasklist nhưng không được mặc nhiên xử lý task.

Bật authentication và authorization trong môi trường thử nghiệm; đã quan sát HTTP 401 khi gọi topology không credentials. Cần kiểm tra cấu hình cuối, quyền cấp Process Definition và quyền trực tiếp/inherited. Không dựa vào việc ẩn nút UI để kết luận server-side security.

## 2. Ma trận quyền mục tiêu

| Actor | Cho phép | Không cho phép |
|---|---|---|
| maker01 / Maker | Claim/complete Maker được giao, lập proposal | Tự duyệt proposal, sửa quyết định Checker |
| checker01 / Checker | Claim/complete Checker được giao, approve/reject | Sửa proposal đã submit, duyệt proposal do chính mình lập |
| viewer01 / Viewer | ACCESS Tasklist trong TC07 | Claim/complete Maker/Checker, thay đổi business state |
| Workflow Admin | Deploy, monitor, retry, cấu hình theo quyền | Không mặc nhiên có quyền nghiệp vụ hoặc tài chính; đặc quyền kỹ thuật phải audit |
| Worker service | Activate/complete/fail job được giao; gọi Domain API theo quyền tối thiểu | Giả danh actor, chuyển tiền, sửa giao dịch nguồn |

## 3. Kiểm soát Maker–Checker cần bổ sung

TC06 chỉ kiểm thử phân vai giữa hai tài khoản thuộc nhóm tách biệt. Ảnh đã quan sát xác nhận Maker hoàn thành và Checker hợp lệ hoàn thành trên instance mới; cần đối chiếu các API từ chối. TC07 kiểm tra Viewer qua giao diện và API, cần đối chiếu tất cả phản hồi hợp lệ. Không coi cơ chế phân nhóm là đảm bảo makerId != checkerId trong mọi trường hợp.

Thiết kế đề xuất: khi submit, Domain Service ghi actor đã xác thực, proposalId, proposalVersion và evidence references. Khi approve/reject, xác minh hồ sơ được giao, quyền, trạng thái, phiên bản và `makerId != checkerId` trên cùng proposal. Actor lấy từ identity tin cậy, không tin username hoặc approved do client tự gửi. Từ chối trước khi hoàn thành user task qua domain gateway hoặc cơ chế enforcement được chứng minh; không để Tasklist/API trực tiếp bypass kiểm soát. Kiểm thử thêm dual membership, sửa payload trái quyền, cross-case access, stale proposal và direct API. Chưa triển khai trong PoC.

## 4. Quyền sở hữu trạng thái

| Dữ liệu / trạng thái | Nguồn chính đề xuất | Camunda |
|---|---|---|
| Hồ sơ ngoại lệ, nguồn giao dịch, rule version | Domain DB / nguồn ngân hàng có thẩm quyền | Giữ ID tham chiếu tối thiểu |
| proposal, evidence, quyết định, actor, version | Domain DB + audit/evidence store | Truyền tham chiếu, phục vụ routing |
| Task/job, process instance, retry, incident | Camunda | Nguồn chính về execution state |
| Financial correction và receipt | Hệ thống có thẩm quyền của ngân hàng | Điều phối/xác minh biên nhận theo policy, không tự sửa tiền |

Trạng thái đề xuất (chưa triển khai): OPEN → UNDER_INVESTIGATION → PENDING_REVIEW → APPROVED hoặc REWORK_REQUIRED. Nếu cần correction bên ngoài, chuyển AWAITING_EXTERNAL_RECEIPT; chỉ CLOSED khi đủ policy/evidence và receipt đã xác minh. Khi evidence thay đổi, có thể REOPENED theo quy tắc được phê duyệt. Workflow Completed không đồng nghĩa với CLOSED hoặc financial finality.

## 5. Variable contract hiện tại và tương lai

| Variable | Hiện tại | Hướng tích hợp |
|---|---|---|
| exceptionId | Input giả lập | ID bất biến trỏ hồ sơ Domain |
| proposal, reason, evidenceRef | Maker Form | Backend kiểm tra nội dung và quyền; lưu revision, reference |
| approved, checkerComment | Checker Form | Sinh từ quyết định đã kiểm chứng, không tin payload trực tiếp |
| validated, decisionRecorded, evidenceSaved, workflowStatus | Worker mô phỏng | Chỉ báo orchestration; không là bằng chứng DB/financial |
| testMode, FORCE_FAILURE | Cờ DEV | Không cho phép kích hoạt tùy ý ở production |

BPMN đã cung cấp chưa có listener xác thực actor hoặc variable mappings hạn chế. Readonly/required của form chỉ là hỗ trợ UI, không thay thế kiểm soát server. Record Decision kiểm tra approved=true nhưng không xác minh identity.

## 6. Tính nhất quán và audit

Đề xuất optimistic locking theo proposalVersion, idempotency key theo hồ sơ/hành động/version, transactional outbox và đối soát giữa Domain DB với workflow. Ghi audit actor, thời gian, hành động, before/after, policy version, evidence references và correlation ID; không ghi mật khẩu hoặc dữ liệu nhạy cảm vào log. Khi incident, quyền retry kỹ thuật không được dùng để bỏ qua nghiệp vụ.

## 7. Review gate

Reviewer cần xác nhận negative tests TC06/07 và bằng chứng state unchanged; xác nhận kiến trúc domain enforcement trước pilot. Tài liệu là đề xuất cho SDD, chưa phải chính sách phân quyền được ngân hàng phê duyệt.
