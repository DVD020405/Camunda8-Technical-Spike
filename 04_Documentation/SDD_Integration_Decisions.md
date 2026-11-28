# SDD INTEGRATION DECISIONS

**Dự án:** Camunda 8 Technical Spike – Transaction Reconciliation Exception Resolver (AI-BANK-15)  
**Phiên bản:** 0.2 | **Ngày:** 28/11/2026 | **Môi trường:** DEV / PoC | **Review:** Pending

## 1. Mục đích

Tài liệu ghi các quyết định đề xuất từ technical spike để đưa vào SDD DV-09 và các phần liên quan. Trạng thái mọi quyết định bên dưới là Proposed / Pending Review, không phải kiến trúc đã duyệt.

## 2. Decision register

| ID | Quyết định đề xuất | Lý do / hệ quả |
|---|---|---|
| DEC-01 | Camunda 8 làm orchestration engine; BPMN executable | Human task, routing, job và incident có thể quan sát; Domain vẫn là nguồn nghiệp vụ |
| DEC-02 | Pin runtime/SDK tương thích, môi trường tái lập | Giảm drift; log hiện ghi runtime 8.10.10; SDK theo lockfile thực tế |
| DEC-03 | Dùng nhóm makers/checkers, least privilege và deny tests | Tách vai trò PoC; hạn chế quyền process-wide/privileged |
| DEC-04 | Domain DB sở hữu business state và proposal revision | Không đồng nhất workflow Completed với case closure |
| DEC-05 | Enforce makerId != checkerId bằng actor tin cậy trước completion | Phân nhóm không đủ cho dual membership hoặc API bypass |
| DEC-06 | Worker idempotent, retry hữu hạn và incident runbook | Tránh side effect trùng, phục hồi có audit |
| DEC-07 | Tách DEV failure simulation khỏi pilot | FORCE_FAILURE/testMode chỉ để kiểm thử, tránh lỗi lan rộng |
| DEC-08 | Evidence và audit lưu bền vững ngoài process variables | Truy xuất, integrity, retention và lineage |
| DEC-09 | Secrets management, TLS, danh tính service và quyền tối thiểu | Không dùng tài khoản admin chung ở pilot; .env.example không có mật khẩu thật |
| DEC-10 | Versioning BPMN/form/worker và quy trình deploy/review | Giữ khả năng tái lập, tránh trộn evidence giữa các phiên bản |
| DEC-11 | Transactional outbox/idempotency và reconciliation job | Xử lý lỗi giữa Domain DB và Camunda; không giả định distributed transaction |
| DEC-12 | Tách financial correction ngoài phạm vi component | Chỉ xác minh biên nhận được cấp quyền; không move money, post journal, alter source hoặc assert legal finality |

## 3. Các lựa chọn đã cân nhắc

**Orchestration:** Camunda điều phối so với tự xây workflow engine trong Backend. Đề xuất Camunda vì yêu cầu runtime BPMN và human tasks; vẫn phải thiết kế integration/API ownership, không đưa toàn bộ logic nghiệp vụ vào BPMN.

**Authorization:** chỉ dựa vào Tasklist/candidate groups so với domain enforcement. Đề xuất cả hai lớp; domain kiểm tra actor, version và ownership trước completion, chặn đường truy cập trực tiếp có thể bypass. Cần chứng minh cơ chế tích hợp và listener/API thực tế.

**Persistence:** process variables so với Domain DB/evidence store. PoC dùng biến mô phỏng; pilot cần DB/audit bền vững, tối thiểu dữ liệu trong workflow, có policy retention.

**Retry:** retry mọi lỗi so với phân loại lỗi. Đề xuất retry lỗi tạm thời có giới hạn, lỗi nghiệp vụ xử lý theo policy, incident vận hành có audit. Sửa tương thích retryBackoff và đo backoff nếu yêu cầu.

## 4. Contract đề xuất (chưa triển khai)

| Hành động | Input tối thiểu | Kết quả / điều kiện |
|---|---|---|
| Start workflow | exceptionId, correlationId, rulesetVersion | Liên kết processInstanceKey với hồ sơ; idempotent |
| Submit proposal | exceptionId, proposalId/version, evidenceRefs, reason | Actor lấy từ auth context; trạng thái PENDING_REVIEW |
| Decide | proposalId/version, decision, checkerComment | Kiểm tra policy, makerId != checkerId, optimistic lock; trả decisionId |
| Record decision | decisionId, correlationId, idempotencyKey | Ghi audit/commit an toàn trước ACK workflow |
| Save evidence | evidenceRefs, decisionId, checksum/version | Lưu hồ sơ evidence bền vững, trả reference |
| Verify receipt | externalReceiptId, evidenceRefs | Xác minh từ nguồn có thẩm quyền; không tự sửa giao dịch |

Các tên trường là đề xuất thiết kế, không khẳng định API đã tồn tại. OpenAPI contract, schema và error semantics cần FE/BE/QA review.

## 5. Traceability

| Nguồn từ spike | Quyết định liên quan |
|---|---|
| TC01–05, BPMN/form | DEC-01, DEC-04, DEC-10 |
| TC06/07 và cấu hình authorization | DEC-03, DEC-05, DEC-09 |
| TC08, Worker normal log | DEC-01, DEC-06, DEC-08 |
| TC09–11, lỗi retryBackoff | DEC-02, DEC-06, DEC-07, DEC-11 |
| RFP scope / controlled resolution | DEC-04, DEC-08, DEC-12 |

## 6. Câu hỏi cần chốt

- IdP/service identity, mapping role và phạm vi truy cập hồ sơ; kênh user task completion không bypass domain guard.
- Mô hình state, proposal version, reopen, receipt verification; storage/retention và audit policy.
- Runtime được hỗ trợ, license, sizing/HA/backup/DR, metrics/alerting, retry policy.
- API contracts, concurrency/idempotency, deployment migration, ownership và release gates.

## 7. Review record

| Hạng mục | Trạng thái |
|---|---|
| Author / tester | VD theo workbook đã gửi |
| Technical / QA / security review | Pending; chưa có xác nhận |
| RFP CAM/CAT, SRS Workflow Requirements, SDD DV-09 | Tham chiếu từ task; cần đối chiếu tài liệu chính thức |
| Approval / G1 | Không claim |

Điều kiện chấp thuận: reviewer xác nhận evidence, kiểm tra giới hạn PoC, thống nhất quyết định và cập nhật SDD chính thức. Không dùng trạng thái Pass trong Excel làm thay thế cho approval.
