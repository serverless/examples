# The AWS base image for MicroVMs, with Node.js from its packages: random values
# from the crypto module differ in every instance started from the snapshot.
FROM public.ecr.aws/lambda/microvms:al2023-minimal
RUN microdnf install -y nodejs24 && microdnf clean all
WORKDIR /app
COPY app.js .
EXPOSE 8080
CMD ["node", "app.js"]
