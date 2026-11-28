
import "dotenv/config";
import createCamundaClient from "@camunda8/orchestration-cluster-api";

// Khởi tạo kết nối Camunda
const camunda = createCamundaClient();

// ========================================
// HÀM GHI LOG
// ========================================
function log(message) {
    console.log(`[${new Date().toISOString()}] ${message}`);
}

// ========================================
// HÀM XỬ LÝ LỖI VÀ GIẢM RETRIES
// ========================================

async function failJob(job, message) {
    const currentRetries = job.retries ?? 1;

    const remainingRetries = Math.max(
        0,
        currentRetries - 1
    );

    log(
        `FAIL REQUEST | Instance: ${job.processInstanceKey}` +
        ` | Job: ${job.jobKey}` +
        ` | Retries: ${currentRetries} -> ${remainingRetries}`
    );

    log(`Error: ${message}`);

    const result = await job.fail({
        errorMessage: message,
        retries: remainingRetries
    });

    log(
        `FAIL ACCEPTED | Instance: ${job.processInstanceKey}` +
        ` | Job: ${job.jobKey}` +
        ` | Remaining retries: ${remainingRetries}`
    );

    return result;
}

// ========================================
// KIỂM TRA KẾT NỐI CAMUNDA
// ========================================
try {
    const topology = await camunda.getTopology();

    log("Connected to Camunda successfully");

    console.log(JSON.stringify(topology, null, 2));
} catch (error) {
    console.error("Cannot connect to Camunda:", error.message);
    process.exit(1);
}

// ========================================
// WORKER 1: VALIDATE DATA
// ========================================
camunda.createJobWorker({
    jobType: "validate-data",
    maxParallelJobs: 1,
    jobTimeoutMs: 30000,

    jobHandler: async (job) => {
        log(`Validate Data | Instance: ${job.processInstanceKey}`);

        const variables = job.variables;

        // Kiểm tra chế độ giả lập lỗi liên tục
        if (process.env.FORCE_FAILURE === "true") {
            return failJob(job, "Simulated system error");
        }

        // Giả lập lỗi tạm thời ở lần đầu tiên
        if (
            variables.testMode === "retry" &&
            job.retries === 3
        ) {
            return failJob(job, "Temporary system error");
        }

        // Kiểm tra mã ngoại lệ
        if (!variables.exceptionId) {
            return failJob(job, "Missing exception ID");
        }

        // Hoàn thành Service Task
        const result = await job.complete({
            validated: true
        });

        log(
            `Validate Data: SUCCESS | Instance: ${job.processInstanceKey}`
        );

        return result;
    }
});

// ========================================
// WORKER 2: RECORD DECISION
// ========================================
camunda.createJobWorker({
    jobType: "record-decision",
    maxParallelJobs: 1,
    jobTimeoutMs: 30000,

    jobHandler: async (job) => {
        log(`Record Decision | Instance: ${job.processInstanceKey}`);

        // Kiểm tra quyết định của Checker
        if (job.variables.approved !== true) {
            return failJob(job, "Approval is required");
        }

        // Ghi nhận quyết định giả lập
        const result = await job.complete({
            decision: "APPROVED",
            decisionRecorded: true
        });

        log("Record Decision: SUCCESS");

        return result;
    }
});

// ========================================
// WORKER 3: SAVE EVIDENCE
// ========================================
camunda.createJobWorker({
    jobType: "save-evidence",
    maxParallelJobs: 1,
    jobTimeoutMs: 30000,

    jobHandler: async (job) => {
        log(`Save Evidence | Instance: ${job.processInstanceKey}`);

        // Mô phỏng lưu bằng chứng
        const result = await job.complete({
            evidenceSaved: true,
            workflowStatus: "COMPLETED"
        });

        log("Save Evidence: SUCCESS");

        return result;
    }
});

// ========================================
// THÔNG BÁO KHỞI ĐỘNG
// ========================================
log("Camunda 8 Technical Spike Worker started");
log("Listening for validate-data");
log("Listening for record-decision");
log("Listening for save-evidence");
