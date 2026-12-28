<!--
title: 'Poll a background job with AWS Lambda durable functions'
description: 'Checkpoint a job receipt, poll with bounded backoff and keep the run ID if the calculation is still in progress.'
layout: Doc
framework: v4
platform: AWS
language: nodeJS
authorLink: 'https://github.com/primitivesystemsdev'
authorName: 'Primitive Systems'
authorAvatar: 'https://avatars.githubusercontent.com/u/371611072?v=4'
-->

# Poll for a job result with a durable Lambda function

[![Verified](https://raw.githubusercontent.com/serverless/examples/verified/badges/aws-node-durable-job.svg)](https://github.com/serverless/examples/blob/verified/results.json)

Start a calculation, checkpoint its run ID and return the result when it is ready. A simulated job lets you test a lost response and a slow worker without a cloud account.

## What it deploys

One Node.js Lambda function with durable execution enabled, a published version, a `durable` alias, an execution role and a CloudWatch Logs group. There is no public endpoint. The default handler simulates the provider in the function, even after deployment.

## Prerequisites

Use Node.js 24.20 or later on the 24.x line. From this directory, run the local tests first.

```sh
npm ci
npm test
```

The AWS durable execution test runner advances the workflow clock locally. The tests intercept job requests and require no AWS credentials, project key or network access after installation.

For deployment you also need [Serverless Framework v4](https://www.serverless.com/framework/docs/getting-started), a Serverless account or license key, and [AWS credentials](https://www.serverless.com/framework/docs/providers/aws/guide/credentials).

## Deploy

Only run this step if you want to create AWS resources.

```sh
serverless deploy
```

If you specify a stage or region, use the same options for invocation and cleanup.

## Try it

```sh
serverless invoke -f worker --path events/forecast.json
```

The caller waits for this short demonstration. The first read reports a running job. The second computes how often 300 units of stock fall short of 30 days of synthetic demand.

```json
{
  "requestId": "store-4",
  "runId": "demo-store-4",
  "finished": true,
  "status": "succeeded",
  "output": { "trials": 100000, "stockouts": 49415, "totalShortfall": 1319085 }
}
```

For a short-lived caller, start asynchronously instead. Save the returned durable execution ARN as `EXECUTION_ARN` before closing the request. Use it with the [AWS CLI](https://docs.aws.amazon.com/cli/latest/reference/lambda/get-durable-execution.html) to check the workflow later.

```sh
serverless invoke -f worker --type Event --path events/forecast.json --json
aws lambda get-durable-execution --durable-execution-arn "$EXECUTION_ARN"
```

## How it works

1. The caller saves a stable `requestId` and stock level before invoking the function. The submit step checkpoints the provider run ID. A lost response before this checkpoint can repeat submission, so the provider must honor the same key and input. Never reuse the ID for a new forecast.
2. [waitForCondition](https://docs.aws.amazon.com/durable-execution/sdk-reference/operations/wait-for-condition/) checks that run up to eight times. Pending states schedule another check after 2, 4, 8, 16 and then 30 seconds at a time. Lambda can suspend between checks. A completed submit step replays its saved result.
3. Inspect the **job** status even if the **workflow** succeeded. A failed job is terminal. A still-running job at the last check returns `finished: false` and its run ID. Continue reading that run outside the workflow. A workflow timeout or failure does not cancel an accepted job.

## Optional external worker

For a calculation that should run outside Lambda, the alternate `primitive.worker` entry point submits a fixed-size [inventory simulation](https://github.com/primitivesystemsdev/examples/blob/fa68a26c596e38ab9a9980e2cb2f872dc4eb26fa/jobs/inventory.ts) using the Primitive SDK. It sends the stock level, seed 41, 100,000 trials and a key derived from the request ID. Use opaque IDs and non-sensitive input. Keep the same project and active job while recovering a submission. A retry can start work if the first request never arrived.

To opt in, prepare the [inventory job in a development project](https://github.com/primitivesystemsdev/examples/blob/fa68a26c596e38ab9a9980e2cb2f872dc4eb26fa/python/README.md#connect-a-development-project). Supply a separate read and run key as `JOBS_API_KEY` through your function's runtime secret configuration. Change `handler: handler.worker` to `handler: primitive.worker` in `serverless.yml` and redeploy. Keep credentials out of source, event data and checkpoint results. Each new request can consume project credit. Use a fresh request ID instead of the sample ID.

If the status request loses its reply, the next check uses the same run ID. If the last read gets no reply, the workflow returns `status: "unconfirmed"` and `finished: false`. Check that run with `GET /v1/runs/{runId}`. Do not start another forecast.

## Cost and cleanup

The local tests create no AWS resources. Deployment can incur charges for [Lambda invocations, durable operations and checkpoint storage](https://aws.amazon.com/lambda/pricing/) and [CloudWatch Logs](https://aws.amazon.com/cloudwatch/pricing/). After any active executions finish, remove the stack.

```sh
serverless remove
```

The optional external worker and project key have a separate lifecycle.

## Next steps

Adjust the poll budget to your own deadline. If the worker can send a completion notification, consider [durable callbacks](https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html) instead of repeated reads.
