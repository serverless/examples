<!--
title: 'FastAPI web app on AWS Lambda Web Functions'
description: 'This example deploys a FastAPI app to AWS Lambda Web Functions with the Serverless Framework, on the Python 3.15 runtime. The app has no Lambda-specific code, and the Framework installs its dependencies as Linux arm64 wheels.'
layout: Doc
framework: v4
platform: AWS
language: Python
authorLink: 'https://github.com/serverless'
authorName: 'Serverless, Inc.'
authorAvatar: 'https://avatars1.githubusercontent.com/u/13742415?s=200&v=4'
-->

# FastAPI web app on AWS Lambda Web Functions

[![Verified](https://raw.githubusercontent.com/serverless/examples/verified/badges/aws-python-fastapi-web-app.svg)](https://github.com/serverless/examples/blob/verified/results.json)

This example deploys a [FastAPI](https://fastapi.tiangolo.com/) app to [AWS Lambda Web Functions](https://docs.aws.amazon.com/lambda/latest/dg/web-functions.html) with one `webApps` entry in `serverless.yml`. [`src/main.py`](https://github.com/serverless/examples/blob/v4/aws-python-fastapi-web-app/src/main.py) defines an ordinary FastAPI app and never starts a server: Lambda runs the HTTP server and imports the app object, and the Serverless Framework installs the app's dependencies for Lambda.

Web functions run Python on the `python3.15` runtime, which AWS offers as a public preview. Check its status on the [Web Function runtimes](https://docs.aws.amazon.com/lambda/latest/dg/web-functions-runtimes.html) page before you use it for production workloads.

## What it deploys

- A Lambda web function, `aws-python-fastapi-web-app-<stage>-api`, that runs the FastAPI app on Python 3.15 and arm64, with a revision that holds this code and its dependencies.
- A public HTTPS endpoint for the web function, `https://<id>.<cell>.lambda-web.<region>.on.aws`.
- An IAM role for the web function, and two CloudWatch Logs log groups: `/aws/lambda/web/aws-python-fastapi-web-app-<stage>-api` and the same name ending in `.local`.

## Prerequisites

- [Python](https://www.python.org/) 3 with pip on your machine. The deploy runs it to download the dependencies as Linux arm64 wheels for Python 3.15, so any Python 3 version works for that. To run the app on your machine, use Python 3.11 or later.
- The Serverless Framework CLI: `npm i -g serverless`. See [Getting started](https://www.serverless.com/framework/docs/getting-started).
- An AWS account, with credentials configured on your machine. See [AWS credentials](https://www.serverless.com/framework/docs/providers/aws/guide/credentials).
- A Serverless account, or a license key in `SERVERLESS_LICENSE_KEY`. The CLI asks you to sign in the first time you run it.

## Deploy

Deploy from this directory:

```bash
serverless deploy
```

Without options, the deploy uses the stage `dev` and the Region `us-east-1`. To change them, pass `--stage` or `--region`, and pass the same options to every later command, including `serverless remove`.

You should see output like this:

```text
Deploying "aws-python-fastapi-web-app" to stage "dev" (us-east-1)
✔ Service deployed to stack aws-python-fastapi-web-app-dev (48s)
endpoint: https://xxxxxxxxxxxxxxxx.xxx.lambda-web.us-east-1.on.aws
```

`endpoint` is the web app's URL. `serverless info` prints it again later. The endpoint is public: anyone with the URL can call it.

## Try it

Call the `/hello/{name}` route with the URL the deploy printed:

```bash
curl https://xxxxxxxxxxxxxxxx.xxx.lambda-web.us-east-1.on.aws/hello/serverless
```

FastAPI answers with status 200 and this body:

```json
{"message":"Hello, serverless, from FastAPI!"}
```

The app answers three routes:

| Route | Response |
| --- | --- |
| `GET /` | `{"message":"Hello from FastAPI on AWS Lambda Web Functions!"}` |
| `GET /hello/{name}` | `{"message":"Hello, <name>, from FastAPI!"}` |
| `GET /health` | `{"status":"ok"}` |

FastAPI also serves its interactive API docs at `/docs`.

`serverless invoke --web-app` sends the same request without the URL at hand, and prints the status, the headers and the body. If you deployed with `--stage` or `--region`, add the same options at the end of this command and of `serverless logs`:

```bash
serverless invoke --web-app api --path /hello/serverless
```

```text
HTTP 200 OK
content-length: 46
content-type: application/json
date: Wed, 09 Dec 2026 21:52:35 GMT,Wed, 09 Dec 2026 21:52:35 GMT
lambda-web-logstream: 2026/12/09/aws-python-fastapi-web-app-dev-api[rev-xxxxx]xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
lambda-web-request-id: XXXXXXXXXXXXXXXXXXXXXXXXXX
server: uvicorn

{"message":"Hello, serverless, from FastAPI!"}
```

The response has two `date` headers, one from uvicorn and one from Lambda, so the command prints both values on one line.

The status line and headers go to standard error and the body to standard output, so `serverless invoke --web-app api --path /health | jq` sees the JSON alone. A status of 400 or above makes the command exit with code 1, so it also works as a health check after a deploy.

## How it works

The whole configuration is one `webApps` entry in [`serverless.yml`](https://github.com/serverless/examples/blob/v4/aws-python-fastapi-web-app/serverless.yml):

```yaml
webApps:
  api:
    entry: src/main.py:app
```

`api` is the web app's name. `entry` names the file that holds the application and, after the colon, the application object in it. A `.py` entry makes this a Python web app, so it runs on `python3.15`. On `serverless deploy`, the Framework:

- zips the service directory, leaving out `.venv/`, `venv/`, `__pycache__/` and `node_modules/`;
- installs the dependencies from [`requirements.txt`](https://github.com/serverless/examples/blob/v4/aws-python-fastapi-web-app/requirements.txt) into the zip as Linux arm64 wheels for Python 3.15, whatever machine you deploy from, with no `custom.pythonRequirements` block;
- creates the web function, a revision that imports `src.main:app`, the public endpoint, and the stack output `ApiWebFunctionUrl` with the endpoint's URL;
- creates the log groups the web function writes to.

`src/main.py` is an ordinary FastAPI app. It has no handler and doesn't listen on a port: Lambda runs the HTTP server, detects that `app` is an ASGI app, and sends it the requests.

```python
from fastapi import FastAPI

app = FastAPI()


@app.get("/hello/{name}")
def hello(name: str):
    return {"message": f"Hello, {name}, from FastAPI!"}
```

The service directory is the root of the package, so `src/` needs no `__init__.py`, and a module you add in `src/` is imported through the package: `from src import db`. Lambda sends many concurrent requests to each execution environment, so keep per-request state in the request, not in module-level variables. Edit `src/main.py` and run `serverless deploy` again to publish a change: the new revision serves the same URL.

An app that can't be imported, for example after a typo in an import, still deploys, and every request then returns status 502 with a `lambda-web-error-type` header. `serverless logs --web-app api` shows the Python error. Run the app on your machine before you deploy to catch these errors early.

### Run it locally

Lambda brings its own server, uvicorn, so `requirements.txt` doesn't list it. Install it next to the dependencies in a virtual environment, then start the app:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt uvicorn==0.55.0
uvicorn src.main:app --reload
```

```text
INFO:     Uvicorn running on http://127.0.0.1:8000 (Press CTRL+C to quit)
```

```bash
curl http://127.0.0.1:8000/health
```

```json
{"status":"ok"}
```

The deploy leaves `.venv/` out of the package.

### Logs

The app's output goes to CloudWatch Logs. `serverless logs --web-app` prints it, together with Lambda's own lines about starting the app and serving requests:

```bash
serverless logs --web-app api
```

```text
{"timestamp":"2026-12-09T21:52:24.636Z","level":"WARNING","message":"LAMBDA_WARNING: This is a preview runtime version and should not be used for production workloads. For further information and to provide feedback, see https://docs.aws.amazon.com/lambda/latest/dg/web-functions-runtimes.html\r"}
{"timestamp":"2026-12-09T21:52:25.401Z","level":"INFO","message":"Started server process [4]"}
{"timestamp":"2026-12-09T21:52:25.402Z","level":"INFO","message":"Waiting for application startup."}
{"timestamp":"2026-12-09T21:52:25.408Z","level":"INFO","message":"Application startup complete."}
{"timestamp":"2026-12-09T21:52:25.417Z","level":"INFO","type":"platform.initReport","region":"us-east-1","record":{"status":"success","revisionId":"rev-xxxxx","instanceId":"xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx","initializationType":"native-http","metrics":{"totalDurationMs":1084.000,"totalCpuTimeMs":1510.000,"maxMemoryUsageMb":188}}}
```

New lines can take a minute to reach CloudWatch Logs. If the command prints `No logs found` right after your first request, run it again. Add `--tail` to follow new lines as they arrive.

## Cost and cleanup

While the example is deployed, Lambda bills each request to the web function, the CPU time the app uses, and the memory each execution environment uses while it runs. CloudWatch Logs bills for the log data it stores, and Amazon S3 for the uploaded code in the deployment bucket. See [Lambda pricing](https://aws.amazon.com/lambda/pricing/), [CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/) and [S3 pricing](https://aws.amazon.com/s3/pricing/). Remove the stack, with the web function, its endpoint, its role and its log groups, when you are done:

```bash
serverless remove
```

## Next steps

- Read [Python web apps](https://www.serverless.com/framework/docs/providers/aws/guide/web-apps#python-web-apps) in the Web Apps docs for `module`, Poetry, Pipenv and uv projects, Docker builds, `build: false` and the errors a deploy can show.
- Serve requests to the deployed URL from your working copy with [Dev Mode](https://www.serverless.com/framework/docs/providers/aws/guide/dev-mode#web-apps): `serverless dev` runs this app with uvicorn from your `.venv`.
- Deploy a Node.js server instead with the [Express web app example](https://github.com/serverless/examples/tree/v4/aws-node-express-web-app).
