
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  mkdtemp,
  mkdir,
  writeFile,
  rm
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const execFileAsync = promisify(execFile);

function safeFilePath(root: string, fileName: string) {
  const normalized = fileName.replace(/\\/g, "/");

  if (
    normalized.startsWith("/") ||
    normalized.split("/").some(
      part => part === ".." || part === ""
    )
  ) {
    throw new Error("Unsafe generated file path: " + fileName);
  }

  const destination = path.resolve(root, normalized);

  if (!destination.startsWith(root + path.sep)) {
    throw new Error("File path is outside deployment directory.");
  }

  return destination;
}

export async function deployWithDocker(
  files: Record<string, string>,
  accessToken: string
) {
  if (!accessToken) {
    throw new Error("Calendly access token is missing.");
  }

  if (!files["Dockerfile"] || !files["package.json"] ||
      !files["src/server.ts"]) {
    throw new Error("Required Docker deployment files are missing.");
  }

  const deploymentId = crypto.randomUUID();
  const imageName = "calendly-integration:" +
    deploymentId.slice(0, 12);

  const tempDir = await mkdtemp(
    path.join(os.tmpdir(), "calendly-deploy-")
  );

  let containerId: string | undefined;

  try {
    for (const [fileName, content] of Object.entries(files)) {
      if (typeof content !== "string") {
        throw new Error("Invalid file content.");
      }

      const destination = safeFilePath(tempDir, fileName);

      await mkdir(path.dirname(destination), {
        recursive: true
      });

      await writeFile(destination, content, {
        encoding: "utf8",
        mode: 0o600
      });
    }

    // Build Docker image
    await execFileAsync(
      "docker",
      [
        "build",
        "--tag",
        imageName,
        "--file",
        "Dockerfile",
        "."
      ],
      {
        cwd: tempDir,
        timeout: 300000,
        maxBuffer: 10 * 1024 * 1024
      }
    );

    // Start container with a dynamically assigned localhost port
    const result = await execFileAsync(
      "docker",
      [
        "run",
        "--detach",
        "--publish",
        "127.0.0.1::3000",
        "--env",
        "CALENDLY_ACCESS_TOKEN=" + accessToken,
        "--env",
        "PORT=3000",
        "--label",
        "integration-builder=true",
        "--label",
        "integration-id=" + deploymentId,
        imageName
      ],
      {
        timeout: 30000,
        maxBuffer: 1024 * 1024
      }
    );

    containerId = result.stdout.trim();

    if (!containerId) {
      throw new Error("Docker did not return a container ID.");
    }

    const portResult = await execFileAsync(
      "docker",
      [
        "port",
        containerId,
        "3000/tcp"
      ],
      {
        timeout: 10000
      }
    );

    const portMatch = portResult.stdout.match(/:(\d+)/);

    if (!portMatch) {
      throw new Error("Could not determine the container port.");
    }

    return {
      deploymentId,
      containerId,
      imageName,
      port: Number(portMatch[1]),
      url: "http://localhost:" + portMatch[1],
      status: "running"
    };
  } catch (error) {
    if (containerId) {
      await execFileAsync(
        "docker",
        ["rm", "--force", containerId]
      ).catch(() => {});
    }

    throw error;
  } finally {
    await rm(tempDir, {
      recursive: true,
      force: true
    });
  }
}
