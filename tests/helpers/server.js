'use strict';

// Test helper: start the real server (`node server.js`) on a free port.
//
// SITE_URL is always passed explicitly (use '' for "unset"): dotenv, which the
// server loads late via services/emailService.js, never overrides variables
// that already exist in the child's environment, so this keeps the tests
// independent of whatever is in the developer's .env.

const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const START_TIMEOUT_MS = 10000;

function getFreePort() {
    return new Promise((resolve, reject) => {
        const probe = net.createServer();
        probe.unref();
        probe.on('error', reject);
        probe.listen(0, '127.0.0.1', () => {
            const { port } = probe.address();
            probe.close(() => resolve(port));
        });
    });
}

async function startServer(env = {}) {
    const port = await getFreePort();
    const child = spawn(process.execPath, ['server.js'], {
        cwd: REPO_ROOT,
        env: { ...process.env, PORT: String(port), SITE_URL: '', ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
    });

    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });

    const exited = new Promise((resolve) => child.once('exit', resolve));

    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            child.kill();
            reject(new Error(`Server did not start within ${START_TIMEOUT_MS} ms.\n${output}`));
        }, START_TIMEOUT_MS);

        const poll = setInterval(() => {
            if (output.includes('Server running')) {
                clearTimeout(timer);
                clearInterval(poll);
                resolve();
            }
        }, 25);

        child.once('exit', (code) => {
            clearTimeout(timer);
            clearInterval(poll);
            reject(new Error(`Server exited early with code ${code}.\n${output}`));
        });
    });

    return {
        port,
        baseUrl: `http://127.0.0.1:${port}`,
        async stop() {
            if (child.exitCode === null && !child.killed) child.kill();
            await exited;
        },
    };
}

module.exports = { startServer, REPO_ROOT };
