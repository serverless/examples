<!--
title: 'Web app with Elastic IPs on AWS Lambda Web Functions'
description: 'This example deploys a web app to AWS Lambda Web Functions whose outbound internet requests come from fixed Elastic IP addresses, ready for a partner''s allow list, without a NAT gateway.'
layout: Doc
framework: v4
platform: AWS
language: nodeJS
authorLink: 'https://github.com/serverless'
authorName: 'Serverless, Inc.'
authorAvatar: 'https://avatars1.githubusercontent.com/u/13742415?s=200&v=4'
-->

# Web app with Elastic IPs on AWS Lambda Web Functions

[![Verified](https://raw.githubusercontent.com/serverless/examples/verified/badges/aws-node-web-app-elastic-ip.svg)](https://github.com/serverless/examples/blob/verified/results.json)

This example deploys a web app to [AWS Lambda Web Functions](https://docs.aws.amazon.com/lambda/latest/dg/web-functions.html) whose outbound internet requests come from fixed Elastic IP addresses in your AWS account. Give those addresses to a partner API, a database or a firewall that accepts only listed IP addresses. One setting does it, `elasticIp: true` in the web app's `vpc`, with no NAT gateway.

## What it deploys

- A VPC with an internet gateway and two public subnets in two Availability Zones, and a security group with no inbound rules.
- A Lambda web function, `web-app-elastic-ip-<stage>-api`, that runs [`src/server.js`](https://github.com/serverless/examples/blob/v4/aws-node-web-app-elastic-ip/src/server.js) on Node.js 24 and arm64, with a public HTTPS endpoint.
- A Lambda network connector that sends the web app's outbound traffic through the two subnets, its operator role, and one service-managed Elastic IP address for each of the connector's network interfaces.
- An IAM role for the web function, and two CloudWatch Logs log groups.

## Prerequisites

- [Node.js](https://nodejs.org/) 24 or later.
- The Serverless Framework CLI: `npm i -g serverless`. See [Getting started](https://www.serverless.com/framework/docs/getting-started).
- An AWS account, with credentials configured on your machine. See [AWS credentials](https://www.serverless.com/framework/docs/providers/aws/guide/credentials).
- A Serverless account, or a license key in `SERVERLESS_LICENSE_KEY`. The CLI asks you to sign in the first time you run it.
- In the Region you deploy to, VPC Block Public Access turned off, or a bidirectional exclusion for the example's subnets; otherwise the deploy succeeds and outbound requests time out. See [VPC Block Public Access](https://docs.aws.amazon.com/vpc/latest/userguide/security-vpc-bpa.html).

## Deploy

Deploy from this directory:

```bash
serverless deploy
```

Without options, the deploy uses the stage `dev` and the Region `us-east-1`. To change them, pass `--stage` or `--region`, and pass the same options to every later command, including `serverless remove`. Creating the network connector takes about 4 minutes.

You should see output like this:

```text
Deploying "web-app-elastic-ip" to stage "dev" (us-east-1)
✔ Service deployed to stack web-app-elastic-ip-dev (311s)
endpoint: https://xxxxxxxxxxxxxxxx.xxx.lambda-web.us-east-1.on.aws

outbound ips:
  api: 198.51.100.24, 203.0.113.75
```

`outbound ips` lists the Elastic IP addresses the web app's requests to the internet come from, one per network interface of its connector. These are the addresses to allow. `serverless info` prints them again later, and `serverless info --json` gives them as `info.outboundIps`.

## Try it

The web app's `/ip` route asks [checkip.amazonaws.com](https://checkip.amazonaws.com) which address its request came from. Call it with the URL the deploy printed:

```bash
curl https://xxxxxxxxxxxxxxxx.xxx.lambda-web.us-east-1.on.aws/ip
```

```json
{"outboundIp":"203.0.113.75"}
```

The address is one of those under `outbound ips`. Every call comes from one of them; which one depends on the network interface that carries the request. Right after the first deploy, a request can time out for up to about a minute while the connector's network finishes setting up.

## How it works

The web app's `vpc` in [`serverless.yml`](https://github.com/serverless/examples/blob/v4/aws-node-web-app-elastic-ip/serverless.yml) names its own subnets and security group, and turns on Elastic IPs:

```yaml
webApps:
  api:
    entry: src/server.js
    vpc:
      subnetIds:
        - !Ref PublicSubnetA
        - !Ref PublicSubnetB
      securityGroupIds:
        - !Ref WebAppSecurityGroup
      elasticIp: true
```

For a web app with a `vpc`, the Framework creates a Lambda network connector, and the web app's outbound traffic leaves through the connector's network interfaces in those subnets. With `elasticIp: true`, Lambda gives each interface an Elastic IP address and the operator role the Framework creates may allocate and associate them. The addresses belong to your account, stay the same for the life of their network interface, and Lambda releases them when it deletes the interface.

Elastic IPs need public subnets: a VPC with an internet gateway, and a route from each subnet to it. The Framework doesn't create VPCs, so the example declares one under `resources`: the VPC, the internet gateway and its attachment, a route table with the `0.0.0.0/0` route to the gateway, two subnets in different Availability Zones, and the security group. A security group with no inbound rules is enough, because requests reach the web app through its endpoint, not through the VPC.

Lambda creates the Elastic IPs only once the gateway is attached, so `resources.extensions` makes the connector, which the Framework names `ApiWebFunctionNetworkConnector`, wait for the public route:

```yaml
resources:
  extensions:
    ApiWebFunctionNetworkConnector:
      DependsOn:
        - PublicRoute
```

[`src/server.js`](https://github.com/serverless/examples/blob/v4/aws-node-web-app-elastic-ip/src/server.js) is a plain Node.js HTTP server with no dependencies. It reads the port from `PORT`, which the Framework sets, and its `/ip` route returns the address that [checkip.amazonaws.com](https://checkip.amazonaws.com) saw.

### When the addresses change

A deploy that changes the web app's `vpc` (its subnets, security groups or `elasticIp`) gives the connector new network interfaces with new addresses, and the web app uses them as soon as its new revision is ready. The deploy prints the new list under `outbound ips`; update the allow lists that name the addresses. After the deploy, the Framework deletes the connector's old version, and Lambda releases its addresses a few minutes later.

## Cost and cleanup

While the example is deployed, AWS bills each Elastic IP address by the hour as a public IPv4 address, also when the web app gets no requests; see [Amazon VPC pricing](https://aws.amazon.com/vpc/pricing/). Lambda bills each request to the web function, the CPU time the server uses and the memory its environments use ([Lambda pricing](https://aws.amazon.com/lambda/pricing/)); CloudWatch Logs bills for the log data it stores ([CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/)), and Amazon S3 for the uploaded code ([S3 pricing](https://aws.amazon.com/s3/pricing/)).

Remove the stack, which deletes the connector and releases its addresses, when you are done:

```bash
serverless remove
```

```text
Removing "web-app-elastic-ip" from stage "dev" (us-east-1)
✔ Service web-app-elastic-ip has been successfully removed (44s)
```

## Next steps

- Read [Elastic IPs](https://www.serverless.com/framework/docs/providers/aws/guide/web-apps#elastic-ips) in the Web Apps docs for the requirements, address changes and errors.
- Give a sandbox the same fixed addresses with [Elastic IPs for sandboxes](https://www.serverless.com/framework/docs/providers/aws/guide/sandboxes#elastic-ips).
- Start from a plain Express server with the [Express web app example](https://github.com/serverless/examples/tree/v4/aws-node-express-web-app).
