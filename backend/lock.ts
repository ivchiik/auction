import fs from "node:fs";
import path from "node:path";

// Two servers writing to one database folder could damage it. Before opening the folder, the
// server creates a small lock file next to it that holds its process id (pid). A second server
// sees the file and refuses to start. A lock left behind by a crashed server is cleared.

const LOCK_ATTEMPTS = 3;

const readOwnerPid = (lockPath: string): number | null => {
  try {
    const pid = Number(fs.readFileSync(lockPath, "utf8").trim());
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
};

const isProcessRunning = (pid: number): boolean => {
  try {
    // Signal 0 does not stop anything. It only checks that the process exists.
    process.kill(pid, 0);
    return true;
  } catch (error: any) {
    // EPERM means the process exists but belongs to another user.
    return error?.code === "EPERM";
  }
};

const releaseLock = (lockPath: string) => {
  // Only delete the file while it still names this process.
  if (readOwnerPid(lockPath) === process.pid) {
    fs.rmSync(lockPath, { force: true });
  }
};

/** Claims the lock or throws a helpful error. Returns a function that gives the lock back. */
export const acquireLock = (lockPath: string): (() => void) => {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });

  for (let attempt = 1; attempt <= LOCK_ATTEMPTS; attempt += 1) {
    try {
      // The "wx" flag creates the file and fails if it already exists, in a single step.
      fs.writeFileSync(lockPath, String(process.pid), { flag: "wx" });
      return () => releaseLock(lockPath);
    } catch (error: any) {
      if (error?.code !== "EEXIST") throw error;
    }

    const ownerPid = readOwnerPid(lockPath);
    if (ownerPid !== null && ownerPid !== process.pid && isProcessRunning(ownerPid)) {
      throw new Error(
        `Another Auction backend (process ${ownerPid}) is already using this database. ` +
          `Stop that server first, or delete ${lockPath} if no server is running.`
      );
    }
    if (ownerPid !== null) {
      // The process that wrote the lock has exited, so the lock is stale.
      fs.rmSync(lockPath, { force: true });
    }
  }

  throw new Error(
    `Could not take the database lock ${lockPath}. ` +
      "If no Auction backend is running, delete that file and start again."
  );
};
