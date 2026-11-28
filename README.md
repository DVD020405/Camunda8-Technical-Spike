# Camunda 8 Technical Spike

**Project:** AI-BANK-15 – Transaction Reconciliation Exception Resolver  
**Môi trường:** Windows / Docker Compose / DEV (PoC)

Thử nghiệm BPMN, Human Task, Maker–Checker, Service Task, Retry và Incident bằng dữ liệu giả lập.

## 1. Tải và cài đặt công cụ

| Công cụ | Link tải / yêu cầu |
|---|---|
| Docker Desktop | [Tải Docker Desktop](https://www.docker.com/products/docker-desktop/) – Windows, bật WSL 2 và virtualization |
| Camunda Desktop Modeler | [Tải Camunda Modeler](https://github.com/camunda/camunda-modeler/releases) – Windows x64; dự án được tạo bằng 5.53.0, target Camunda 8.10 |
| Camunda Docker Compose | [Hướng dẫn tải bộ Docker Compose](https://docs.camunda.io/docs/self-managed/quickstart/developer-quickstart/docker-compose/install-start/) – dùng bộ 8.10 tương ứng runtime 8.10.10 của dự án |
| Node.js | [Tải Node.js](https://nodejs.org/en/download) – phiên bản 22 trở lên, có npm |
| Visual Studio Code | [Tải VS Code](https://code.visualstudio.com/download) |

### Tải và mở Camunda Modeler

1. Mở trang tải Modeler ở trên, chọn bản Windows x64 tương thích với target 8.10; ưu tiên bản 5.53.0 đã dùng để tạo BPMN/Forms nếu có.
2. Tải file ZIP, nhấn chuột phải → **Extract All**. Ví dụ giải nén vào `F:\camunda-modeler`.
3. Mở file `Camunda Modeler.exe` trong thư mục đã giải nén (hoặc executable Modeler tương ứng với gói tải).
4. Có thể mở bằng PowerShell nếu tên file và đường dẫn đúng như ví dụ:

```powershell
cd F:\camunda-modeler
& '.\Camunda Modeler.exe'
```

Modeler là công cụ vẽ, deploy và chạy BPMN; runtime chạy riêng bằng Docker. Không cần khởi động c8run khi đã dùng Docker Compose.

## 2. Chạy Docker và Camunda Runtime

1. Mở Docker Desktop, chờ Docker Engine sẵn sàng.
2. Tải và giải nén **toàn bộ** bộ Docker Compose tương ứng, giữ các thư mục cấu hình ẩn, file `.env` và `docker-compose.yaml`. Máy thực hiện PoC dùng `F:\docker-compose-8.10`.
3. Mở PowerShell và chạy (thay đường dẫn nếu khác):

```powershell
cd F:\docker-compose-8.10
docker --version
docker compose version
docker info
docker compose config --quiet
docker compose up -d
docker compose ps -a
```

Đợi service `orchestration` ở trạng thái `healthy`. Xem log khi chưa sẵn sàng:

```powershell
docker compose logs --tail=100 orchestration
```

| Thành phần | Địa chỉ trên môi trường PoC |
|---|---|
| Operate | http://localhost:8080/operate |
| Tasklist | http://localhost:8080/tasklist |
| Admin | http://localhost:8080/admin |
| REST API | http://localhost:8080/v2 |

### Bật phân quyền (chỉ cấu hình một lần nếu chưa bật)

Trong `docker-compose.yaml`, thêm hoặc cập nhật các dòng sau trong `environment` của service `orchestration` (nếu cấu hình dạng danh sách). Giữ nguyên các biến môi trường khác; bảo đảm đã có tài khoản quản trị hợp lệ trước khi bật.

```yaml
- CAMUNDA_SECURITY_AUTHENTICATION_METHOD=basic
- CAMUNDA_SECURITY_AUTHENTICATION_UNPROTECTEDAPI=false
- CAMUNDA_SECURITY_AUTHORIZATIONS_ENABLED=true
```

```powershell
docker compose config --quiet
docker compose up -d orchestration
docker compose ps -a
curl.exe -i http://localhost:8080/v2/topology
curl.exe -i -u demo http://localhost:8080/v2/topology
```

Sau khi runtime sẵn sàng, request không xác thực dự kiến trả 401; request Admin hợp lệ dự kiến trả 200. Nhập mật khẩu DEV khi curl yêu cầu.

Trong Admin, tạo Users, Groups và gán quyền:

| User | Group | Role / quyền |
|---|---|---|
| `demo` | — | Admin DEV |
| `maker01` | `makers` | `task-worker` |
| `checker01` | `checkers` | `task-worker` |
| `viewer01` | Không thuộc makers/checkers | Chỉ `COMPONENT: tasklist — ACCESS` |

Gán hai group vào role `task-worker`. Kiểm tra quyền `READ`, `CLAIM`, `COMPLETE` trên `USER_TASK` theo các thuộc tính `assignee`, `candidateUsers`, `candidateGroups`, và quyền `COMPONENT: tasklist — ACCESS`. Không cấp quyền Admin hoặc quyền xử lý task rộng cho Maker, Checker, Viewer. Không tạo trùng authorization đã tồn tại.

## 3. Cài đặt và chạy code Node.js Worker

Mở VS Code → File → Open Folder → chọn thư mục gốc `Camunda8_Technical_Spike`. Mở Terminal (`Ctrl +` phím backtick). Từ thư mục gốc chạy:

```powershell
cd .\02_Worker
node --version
npm --version
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

`npm ci` sử dụng `package-lock.json` đi kèm. Nếu thiếu lockfile, lấy lại từ bộ mã nguồn bàn giao. Mở file `02_Worker/.env` và điền:

```env
CAMUNDA_REST_ADDRESS=http://localhost:8080
CAMUNDA_AUTH_STRATEGY=BASIC
CAMUNDA_BASIC_AUTH_USERNAME=demo
CAMUNDA_BASIC_AUTH_PASSWORD=YOUR_LOCAL_PASSWORD
FORCE_FAILURE=false
```

Thay `YOUR_LOCAL_PASSWORD` bằng mật khẩu thực tế. Đây là `.env` của Worker, không phải `.env` của Docker Compose. Không commit mật khẩu. Dùng tài khoản Admin chỉ trong PoC; khi tích hợp cần tài khoản dịch vụ quyền tối thiểu.

Kiểm tra và chạy code:

```powershell
node --check worker.js
npm start
```

Terminal dự kiến hiển thị:

```text
Connected to Camunda successfully
Camunda 8 Technical Spike Worker started
Listening for validate-data
Listening for record-decision
Listening for save-evidence
```

Giữ Terminal chạy khi thực hiện test. Nếu muốn lưu log, dừng Worker bằng `Ctrl+C`, rồi chạy (vẫn ở `02_Worker`):

```powershell
New-Item -ItemType Directory -Force ..\03_Test_Evidence\Worker_Logs
npm start 2>&1 | Tee-Object -FilePath ..\03_Test_Evidence\Worker_Logs\worker-normal-new.log
```

Dùng tên log riêng cho mỗi lần chạy để không ghi đè minh chứng cũ. Không chạy đồng thời nhiều Worker có cấu hình `FORCE_FAILURE` khác nhau.

## 4. Kết nối và chạy Camunda Modeler

1. Mở `01_Workflow/Camunda8_Technical_Spike_v0.1.bpmn`, `Maker.form` và `Checker.form` trong Modeler.
2. Nhấn **manage connections** → **Add Camunda 8 connection**.

| Trường            | Giá trị |
|---------|---------|
| Name              | Camunda Docker Local |
| Target            | Camunda 8 Self-Managed |
| Connection URL    | `http://localhost:8080/v2` |
| Operate URL       | `http://localhost:8080/operate` |
| Tasklist URL      | `http://localhost:8080/tasklist` |
| Authentication    | Basic |
| Username          | `demo` (hoặc tài khoản DEV có quyền) |
| Password          | Mật khẩu DEV thực tế |
| Logical Tenant ID | Để trống nếu không dùng tenant riêng |

3. Nhấn **Add**, chọn kết nối `Camunda Docker Local` thay cho `c8run (local)`.
4. Nhấn Deploy cho `Maker.form` và `Checker.form`, sau đó Deploy file BPMN. Nếu đã deploy đúng phiên bản thì không cần deploy lại.
5. Trong tab BPMN nhấn nút **Run** (hình tam giác). Dán JSON ở mục 5 vào **Variables (optional)**, để trống Business ID, nhấn **Start BPMN process instance**.
6. Mở Operate bằng Admin, ghi lại Process Instance Key và kiểm tra đúng `exceptionId`.

### Cách xử lý Human Task

- **Maker:** mở Tasklist, đăng nhập `maker01`, chọn Maker Proposes Resolution đúng instance → Assign to me → nhập Form → Complete task.
- **Checker:** đăng xuất Maker (hoặc dùng phiên trình duyệt khác), đăng nhập `checker01`, chọn Checker Reviews đúng instance → Assign to me → nhập nhận xét, tích hoặc bỏ tích Approve Proposal → Complete task.

Dữ liệu Maker Form mẫu (đổi mã evidence theo exception đang test):

| Trường              | Nội dung |
|----------|----------|
| Exception ID        | Tự hiển thị từ Variables |
| Proposed Resolution | Confirm the matching transaction. |
| Reason              | Transaction reference and amount are consistent. |
| Evidence Reference  | EVD-001 |

Checker Form: tích Approve Proposal để gửi `approved=true`; bỏ tích để gửi `approved=false`. Checker Comment là trường bắt buộc, ví dụ `The proposal is valid. Approved.` hoặc `Insufficient evidence. Please revise.`

## 5. Variables và cách chạy từng Test Case (TC01–TC11)

Các JSON dưới đây được nhập vào Modeler khi **khởi tạo instance**. `approved` luôn là boolean `false` lúc bắt đầu; không dùng chuỗi `"false"`. Chỉ TC10 đặt `FORCE_FAILURE=true`. TC02, TC03, TC04 và TC08 có thể dùng chung instance EX-001 theo thứ tự nếu thu đủ minh chứng; nếu chạy riêng, tạo instance mới với JSON tương ứng và ghi Key thực tế.

### TC01 – Deploy BPMN / Forms

- `FORCE_FAILURE=false`.
- Deploy `Maker.form`, `Checker.form` và BPMN theo mục 4.
- **Variables:** không cần vì test chỉ kiểm tra Deploy, chưa Start instance.
- Mong đợi: Deploy thành công. Evidence: `TC01_Deploy_Success.png` và ảnh Deploy Forms nếu cần.

### TC02 – Start Process

`FORCE_FAILURE=false`

```json
{
  "exceptionId": "EX-001",
  "testMode": "normal",
  "approved": false
}
```

Start instance → mở Operate → Validate Data thành công, Maker Proposes Resolution đang Waiting, `validated=true`. Lưu `TC02_Process_Started.png`.

### TC03 – Maker Submit

`FORCE_FAILURE=false`

```json
{
  "exceptionId": "EX-001",
  "testMode": "normal",
  "approved": false
}
```

Dùng instance TC02 đang chờ Maker, hoặc Start mới bằng JSON trên. Đăng nhập `maker01`, điền Form như mục 4, Complete. Mong đợi: Checker Reviews đang Waiting, có `proposal`, `reason`, `evidenceRef`. Lưu `TC03_Maker_Form.png`, `TC03_Maker_Submit.png`.

### TC04 – Checker Approve

`FORCE_FAILURE=false`

```json
{
  "exceptionId": "EX-001",
  "testMode": "normal",
  "approved": false
}
```

Tiếp tục instance TC03 đang chờ Checker, hoặc chạy mới và hoàn thành Maker trước. Đăng nhập `checker01`, nhận Task, tích Approve Proposal, nhập Checker Comment rồi Complete. Mong đợi: `approved=true`, nhánh Yes, Record Decision và Save Evidence thành công, process Completed. Lưu `TC04_Checker_Form.png`, `TC04_Checker_Approve.png`.

### TC05 – Checker Reject

`FORCE_FAILURE=false`

```json
{
  "exceptionId": "EX-002",
  "testMode": "normal",
  "approved": false
}
```

Start mới → Maker hoàn thành (Evidence Reference `EVD-002`) → Checker nhận Task, **không tích** Approve Proposal, nhập `Insufficient evidence. Please revise.` → Complete. Mong đợi: `approved=false`, gateway đi nhánh No, Maker được kích hoạt lại trên cùng instance. Lưu `TC05_Checker_Reject_Form.png`, `TC05_Checker_Reject.png`.

### TC06 – Maker Self-Approval

`FORCE_FAILURE=false`

```json
{
  "exceptionId": "EX-005",
  "testMode": "normal",
  "approved": false
}
```

1. Start mới → `maker01` hoàn thành Maker Form (`EVD-005`).
2. Trong Operate xác nhận Checker đang Waiting, candidate group `checkers`.
3. Vẫn đăng nhập `maker01`, thử xem, nhận và hoàn thành Checker Task trên Tasklist và API (mục 6).
4. Mong đợi: Maker bị từ chối claim/complete, `approved=false`, Checker vẫn Waiting. Lưu `TC06_Self_Approval_Test.png`, `TC06_API_Forbidden.png`, `TC06_Checker_Still_Waiting.png`.
5. Đăng nhập `checker01`, phê duyệt hợp lệ và kiểm tra Completed. Lưu `TC06_Checker_Authorized.png`, `TC06_Process_Completed.png`.

### TC07 – Unauthorized User

`FORCE_FAILURE=false`

```json
{
  "exceptionId": "EX-006",
  "testMode": "normal",
  "approved": false
}
```

Start mới → `viewer01` thử nhận/hoàn thành Maker Task trên Tasklist và API (mục 6). Xác nhận Maker vẫn Waiting. Sau đó `maker01` hoàn thành đề xuất (`EVD-006`), `viewer01` thử nhận/hoàn thành Checker Task. Mong đợi: cả hai thao tác trái quyền bị từ chối, trạng thái không đổi. Lưu `TC07_Viewer_Maker_Denied.png`, `TC07_Unauthorized_User_Test.png`, `TC07_API_Forbidden.png`, `TC07_Task_State_Unchanged.png`. Có thể cho `checker01` phê duyệt hợp lệ sau khi lưu minh chứng.

### TC08 – Service Task / Worker Success

`FORCE_FAILURE=false`

```json
{
  "exceptionId": "EX-001",
  "testMode": "normal",
  "approved": false
}
```

Dùng instance TC04 đã Completed hoặc chạy mới đầy đủ Maker và Checker Approve. Kiểm tra log của cùng instance có cả ba worker thành công: Validate Data, Record Decision, Save Evidence. Kiểm tra Variables:

```json
{
  "validated": true,
  "approved": true,
  "decision": "APPROVED",
  "decisionRecorded": true,
  "evidenceSaved": true,
  "workflowStatus": "COMPLETED"
}
```

Lưu `TC08_Worker_Success.png`, `worker-normal.log` (hoặc log mới tương ứng). Record Decision và Save Evidence chỉ ghi biến mô phỏng, không ghi nghiệp vụ vào database thật.

### TC09 – Retry

`FORCE_FAILURE=false`. Dừng Worker cũ nếu đang chạy, khởi động với log riêng từ `02_Worker`:

```powershell
npm start 2>&1 | Tee-Object -FilePath ..\03_Test_Evidence\Worker_Logs\worker-retry.log
```

```json
{
  "exceptionId": "EX-003",
  "testMode": "retry",
  "approved": false
}
```

Start mới. Worker giả lập `Temporary system error` ở lần đầu (retries 3 → 2); thử lại sau backoff 3000 ms và thành công. Mong đợi: cùng instance chuyển sang Maker Waiting, `validated=true`, không có Incident đang hoạt động. Lưu `TC09_Retry_Log.png`, `TC09_Retry_Success.png`.

### TC10 – Incident

Dừng Worker bằng `Ctrl+C`. Sửa `02_Worker/.env` thành `FORCE_FAILURE=true`, lưu, chạy lại từ `02_Worker`:

```powershell
npm start 2>&1 | Tee-Object -FilePath ..\03_Test_Evidence\Worker_Logs\worker-incident.log
```

```json
{
  "exceptionId": "EX-004",
  "testMode": "normal",
  "approved": false
}
```

Start mới. Mong đợi: `Simulated system error`, retries giảm 3 → 2 → 1 → 0, Incident xuất hiện tại Validate Data, chưa chuyển sang Maker. Lưu `TC10_Incident_Log.png`, `TC10_Incident.png`. Ghi lại Process Instance Key để dùng TC11. Chỉ bật lỗi liên tục trong DEV cô lập, vì nó ảnh hưởng mọi job `validate-data` mà Worker nhận.

### TC11 – Resolve Incident

**Không Start instance mới.** Dùng chính Process Instance Key của TC10. Variables hiện có trước phục hồi:

```json
{
  "exceptionId": "EX-004",
  "testMode": "normal",
  "approved": false
}
```

1. Dừng Worker bằng `Ctrl+C`, sửa `.env` thành `FORCE_FAILURE=false`, lưu.
2. Khởi động Worker từ `02_Worker`:

```powershell
npm start 2>&1 | Tee-Object -FilePath ..\03_Test_Evidence\Worker_Logs\worker-recovery.log
```

3. Mở Operate → chọn instance TC10 → chọn Incident → Retry/Resolve (nếu yêu cầu, đặt retries dương và xác nhận).
4. Mong đợi: Incident được giải quyết, Validate Data thành công, Maker Waiting, `validated=true`, cùng Process Instance Key với TC10.
5. Lưu `TC11_Recovery_Log.png`, `TC11_Incident_Resolved.png`.

## 6. Kiểm thử API cho TC06 và TC07

Thực hiện trên DEV, trong PowerShell mới khi task mục tiêu đang Waiting. Không dùng tài khoản Admin để thực hiện thao tác trái quyền.

Lấy User Task Key bằng tài khoản Admin:

```powershell
$instanceKey = Read-Host 'Nhap Process Instance Key'
@{filter=@{processInstanceKey=$instanceKey}} | ConvertTo-Json -Depth 5 | Set-Content -Encoding ascii tc-search.json
curl.exe -sS -u demo -X POST 'http://localhost:8080/v2/user-tasks/search' -H 'Content-Type: application/json' --data-binary '@tc-search.json'
$taskKey = Read-Host 'Nhap User Task Key cua task dang Waiting'
$user = Read-Host 'Nhap maker01 (TC06) hoac viewer01 (TC07)'
curl.exe -i -u $user http://localhost:8080/v2/authentication/me
```

Chọn đúng `userTaskKey` trong kết quả (không phải Process Instance Key). Tạo request tự nhận task:

```powershell
@{assignee=$user;allowOverride=$false;action='claim'} | ConvertTo-Json | Set-Content -Encoding ascii tc-claim.json
curl.exe -i -u $user -X POST "http://localhost:8080/v2/user-tasks/$taskKey/assignment" -H 'Content-Type: application/json' --data-binary '@tc-claim.json'
```

Thử hoàn thành Checker Task (TC06/TC07):

```powershell
@{variables=@{approved=$true;checkerComment='Unauthorized approval test'}} | ConvertTo-Json -Depth 5 | Set-Content -Encoding ascii tc-complete.json
curl.exe -i -u $user -X POST "http://localhost:8080/v2/user-tasks/$taskKey/completion" -H 'Content-Type: application/json' --data-binary '@tc-complete.json'
```

Khi kiểm thử Maker Task của TC07, tạo payload thay thế trước khi chạy lệnh `/completion`:

```powershell
@{variables=@{proposal='Unauthorized proposal';reason='Unauthorized user test';evidenceRef='EVD-006-TEST'}} | ConvertTo-Json -Depth 5 | Set-Content -Encoding ascii tc-complete.json
```

Mong đợi HTTP 403 do thiếu quyền; xác nhận task vẫn Waiting, không bị gán hoặc hoàn thành trái phép. HTTP 204 là thao tác thành công (Fail đối với test trái quyền); 401 là lỗi xác thực, 400 là lỗi request, 404/409 cần xác minh task và trạng thái. Nếu claim trái quyền thành công, dừng test trên instance đó và ghi Fail. Tasklist trống không đủ chứng minh phân quyền phía server. TC06 chỉ kiểm chứng hai nhóm riêng biệt; production cần kiểm tra danh tính Maker khác Checker ở cấp nghiệp vụ.

## 7. Dừng hệ thống và lưu kết quả

- Dừng Worker: `Ctrl+C` trong Terminal Worker.
- Dừng Docker Compose (giữ dữ liệu):

```powershell
cd F:\docker-compose-8.10
docker compose stop
```

Không chạy `docker compose down -v` nếu muốn giữ users, process và evidence.

Lưu ảnh vào `03_Test_Evidence/Screenshots/`, log vào `03_Test_Evidence/Worker_Logs/`. Cập nhật Status, Actual Result, Process Instance Key và Evidence trong `Test_Cases.xlsx` (hoặc tên workbook hiện có) theo kết quả thực tế. Không đánh Pass khi chưa có xác nhận.

**Lưu ý bàn giao:** README dùng đường dẫn và cổng của PoC hiện tại. Bộ Compose đầy đủ chưa có trong mã nguồn đã gửi, cần cung cấp bản cấu hình đã loại secrets để reviewer tái lập đúng runtime. Không sử dụng dữ liệu ngân hàng thật. Xem các báo cáo trong `04_Documents/`.

### Tài liệu tham khảo

- [Cài Desktop Modeler](https://docs.camunda.io/docs/components/modeler/desktop-modeler/install-the-modeler/)
- [Kết nối Modeler với Camunda](https://docs.camunda.io/docs/components/modeler/desktop-modeler/connect-to-camunda-8/)
- [Docker Compose quickstart](https://docs.camunda.io/docs/self-managed/quickstart/developer-quickstart/docker-compose/install-start/)
- [Camunda TypeScript SDK](https://camunda.github.io/orchestration-cluster-api-js/)
