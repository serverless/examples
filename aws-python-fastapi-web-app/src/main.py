from fastapi import FastAPI

app = FastAPI()


@app.get("/")
def root():
    return {"message": "Hello from FastAPI on AWS Lambda Web Functions!"}


@app.get("/hello/{name}")
def hello(name: str):
    return {"message": f"Hello, {name}, from FastAPI!"}


@app.get("/health")
def health():
    return {"status": "ok"}
