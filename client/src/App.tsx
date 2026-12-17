
import { useEffect, useState, type FormEvent } from "react";
import JSZip from "jszip";
import Editor from "@monaco-editor/react";

import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Code2,
  Database,
  Download,
  FileCode2,
  FlaskConical,
  Globe,
  KeyRound,
  Layers3,
  LockKeyhole,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow,
} from "lucide-react";

const API = "http://localhost:4000/api";

type Integration = {
  id: string;
  name: string;
  docsUrl: string;
  authType: string;
  status: string;
  code: string;
  mode: string;
  note: string;
  test?: any;
  files?: Record<string, string>;
};

export default function App() {
  const [items, setItems] = useState<Integration[]>([]);
  const [active, setActive] = useState<Integration | null>(null);

  const [name, setName] = useState("Calendly");
  const [url, setUrl] = useState(
    "https://developer.calendly.com/api-docs/4b402d5ab3edd-calendly-developer"
  );
  const [auth, setAuth] = useState("bearer");
  const [description, setDescription] = useState(
    "Retrieve users and usage data"
  );

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [ai, setAi] = useState(false);
  const [tab, setTab] = useState("code");

  const [projectFiles, setProjectFiles] = useState<
    Record<string, string>
  >({});
  const [selectedFile, setSelectedFile] = useState("");

  const [calStatus, setCalStatus] = useState<any>({
    configured: false,
    connected: false,
  });

  const [calData, setCalData] = useState<any>(null);
  const [calBusy, setCalBusy] = useState(false);
  const [inviteeEventId, setInviteeEventId] = useState("");

  // Load integrations and application status
  async function refresh() {
    try {
      const r = await fetch(API + "/integrations");
      const d = await r.json();

      setItems(d);

      const h = await fetch(API + "/health").then((x) =>
        x.json()
      );

      setAi(h.aiEnabled);

      const cs = await fetch(API + "/calendly/status").then((x) =>
        x.json()
      );

      setCalStatus(cs);
    } catch {
      setNotice(
        "Backend unavailable. Start the server with npm run dev."
      );
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  // Load generated project files
  async function loadFiles(id: string) {
    try {
      const response = await fetch(
        `${API}/integrations/${id}/files`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not load project files"
        );
      }

      const files = data.files || {};

      setProjectFiles(files);
      setSelectedFile(Object.keys(files)[0] || "");

      if (Object.keys(files).length === 0) {
        setNotice("No multi-file project found for this integration.");
      }
    } catch (error: any) {
      setProjectFiles({});
      setSelectedFile("");
      setNotice(error.message);
    }
  }

  // Save all generated files
  async function saveFiles() {
    if (!active) return;

    try {
      const response = await fetch(
        `${API}/integrations/${active.id}/files`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            files: projectFiles,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not save project files"
        );
      }

      setNotice("All project files saved successfully.");
    } catch (error: any) {
      setNotice(error.message);
    }
  }

  // Download complete project as ZIP
  async function downloadZip() {
    if (!active || Object.keys(projectFiles).length === 0) {
      setNotice("No project files available to download.");
      return;
    }

    try {
      const zip = new JSZip();

      Object.entries(projectFiles).forEach(([path, content]) => {
        zip.file(path, content);
      });

      const blob = await zip.generateAsync({
        type: "blob",
      });

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = downloadUrl;
      link.download = `${active.name
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "-")}-project.zip`;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);

      setNotice("Project ZIP downloaded successfully.");
    } catch (error: any) {
      setNotice("ZIP download failed: " + error.message);
    }
  }

  // Generate integration
  async function generate(e: FormEvent) {
    e.preventDefault();

    setLoading(true);
    setNotice("");

    try {
      const r = await fetch(API + "/integrations/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          docsUrl: url,
          authType: auth,
          description,
        }),
      });

      const d = await r.json();

      if (!r.ok) {
        throw Error(d.error || "Generation failed");
      }

      setActive(d);
      setItems((x) => [d, ...x]);

      await loadFiles(d.id);

      setTab("code");

      setNotice(
        d.mode === "demo"
          ? "Demo code generated. Add an OpenAI key for model-powered generation."
          : d.mode === "offline-multifile"
            ? "Multi-file integration generated successfully using the local template."
            : "Integration code generated. Review before testing."
      );
    } catch (e: any) {
      setNotice(e.message);
    } finally {
      setLoading(false);
    }
  }

  // Save single-file code (legacy integrations)
  async function saveCode(code: string) {
    if (!active) return;

    setActive({
      ...active,
      code,
    });

    try {
      const response = await fetch(
        `${API}/integrations/${active.id}/code`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            code,
          }),
        }
      );

      if (!response.ok) {
        throw new Error("Could not save code");
      }

      setNotice("Code saved successfully.");
    } catch (error: any) {
      setNotice(error.message);
    }
  }

  // Static validation
  async function test() {
    if (!active) return;

    setBusy(true);

    try {
      const r = await fetch(
        `${API}/integrations/${active.id}/test`,
        {
          method: "POST",
        }
      );

      const d = await r.json();

      const updated = {
        ...active,
        test: d,
        status: d.passedAll
          ? "sandbox-passed"
          : "needs-review",
      };

      setActive(updated);

      setItems((xs) =>
        xs.map((x) =>
          x.id === active.id ? updated : x
        )
      );

      setTab("test");

      setNotice(
        "Static validation completed. No generated code was executed."
      );
    } catch {
      setNotice("Validation failed.");
    } finally {
      setBusy(false);
    }
  }

  // Deployment approval
  async function deploy() {
    if (!active) return;

    setBusy(true);

    try {
      const r = await fetch(
        `${API}/integrations/${active.id}/deploy`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            confirmation: "I_HAVE_REVIEWED_AND_APPROVE",
          }),
        }
      );

      const d = await r.json();

      if (!r.ok) {
        throw Error(d.error || "Deployment approval failed");
      }

      const updated = {
        ...active,
        status: d.status,
      };

      setActive(updated);

      setItems((xs) =>
        xs.map((x) =>
          x.id === active.id ? updated : x
        )
      );

      setNotice(d.message);
    } catch (e: any) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }

  // Status badge
  const status = (s: string) => (
    <span
      className={
        "pill " +
        (s === "sandbox-passed" ||
        s === "deployment-approved"
          ? "green"
          : s === "needs-review"
            ? "amber"
            : "")
      }
    >
      {s.replace(/-/g, " ")}
    </span>
  );

  // Live Calendly API
  async function loadCalendly(path: string) {
    setCalBusy(true);

    try {
      const r = await fetch(API + path);
      const d = await r.json();

      if (!r.ok) {
        throw Error(d.error || "Calendly request failed");
      }

      setCalData(d);
      setNotice("Live Calendly data loaded successfully.");
    } catch (e: any) {
      setNotice(e.message);
    } finally {
      setCalBusy(false);
    }
  }

  // Open an existing integration
  async function openIntegration(item: Integration) {
    setActive(item);
    setTab("code");
    await loadFiles(item.id);
  }

  // New integration
  function newIntegration() {
    setActive(null);
    setProjectFiles({});
    setSelectedFile("");
    setName("");
    setUrl("");
    setTab("code");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  return (
    <div className="app">
      {/* SIDEBAR */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brandmark">
            <Layers3 size={19} />
          </div>

          <span>cloudeagle</span>
          <small>INTEGRATIONS</small>
        </div>

        <div className="workspace">
          <div className="avatar">CE</div>

          <div>
            <b>Acme Workspace</b>
            <small>Free workspace</small>
          </div>

          <ChevronDown size={15} />
        </div>

        <div className="navlabel">WORKSPACE</div>

        <div className="nav active">
          <Workflow size={17} />
          Integration builder
        </div>

        <div className="nav">
          <Activity size={17} />
          Activity logs
        </div>

        <div className="nav">
          <KeyRound size={17} />
          Credentials
        </div>

        <div className="nav">
          <ShieldCheck size={17} />
          Security center
        </div>

        <div className="sidebarbottom">
          <div className="help">
            <div className="helpicon">
              <LockKeyhole size={17} />
            </div>

            <b>Secure by design</b>

            <p>
              Generated code is reviewed and validated before
              production approval.
            </p>
          </div>

          <div className="profile">
            <div className="avatar purple">AK</div>

            <div>
              <b>Admin User</b>
              <small>Workspace admin</small>
            </div>

            <ChevronDown size={15} />
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main">
        <header>
          <div className="crumb">
            Workspace <span>/</span> Integrations <span>/</span>{" "}
            <b>Builder</b>
          </div>

          <div className="headright">
            <span className="aiindicator">
              <i />
              AI {ai ? "connected" : "demo mode"}
            </span>

            <button className="iconbtn" onClick={refresh}>
              <RefreshCw size={16} />
            </button>

            <div className="avatar purple">AK</div>
          </div>
        </header>

        <div className="content">
          {/* PAGE INTRO */}
          <div className="pageintro">
            <div>
              <div className="eyebrow">
                <Sparkles size={14} />
                AI-POWERED WORKFLOW
              </div>

              <h1>Integration builder</h1>

              <p>
                Connect any SaaS application. Let AI do the heavy
                lifting.
              </p>
            </div>

            <button className="secondary" onClick={newIntegration}>
              <Plus size={16} />
              New integration
            </button>
          </div>

          {/* WORKFLOW STEPS */}
          <div className="steps">
            <div className="step done">
              <span>1</span>
              <div>
                <b>Configure</b>
                <small>API documentation</small>
              </div>
            </div>

            <div className="stepLine" />

            <div className={"step " + (active ? "done" : "")}>
              <span>2</span>
              <div>
                <b>Generate</b>
                <small>AI code generation</small>
              </div>
            </div>

            <div className="stepLine" />

            <div className={"step " + (active?.test ? "done" : "")}>
              <span>3</span>
              <div>
                <b>Validate</b>
                <small>Sandbox checks</small>
              </div>
            </div>

            <div className="stepLine" />

            <div
              className={
                "step " +
                (active?.status === "deployment-approved"
                  ? "done"
                  : "")
              }
            >
              <span>4</span>
              <div>
                <b>Deploy</b>
                <small>Production approval</small>
              </div>
            </div>
          </div>

          {/* CONFIGURATION AND OUTPUT */}
          <div className="grid">
            {/* CONFIGURATION */}
            <section className="panel config">
              <div className="panelhead">
                <div className="headingicon">
                  <Globe size={18} />
                </div>

                <div>
                  <h2>Connect an application</h2>
                  <p>
                    Start with the provider's API documentation.
                  </p>
                </div>
              </div>

              <form onSubmit={generate}>
                <label>APPLICATION NAME</label>

                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Calendly"
                  required
                />

                <label>API DOCUMENTATION URL</label>

                <div className="urlinput">
                  <Globe size={16} />

                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://developer.example.com/docs"
                    required
                  />
                </div>

                <label>AUTHENTICATION METHOD</label>

                <select
                  value={auth}
                  onChange={(e) => setAuth(e.target.value)}
                >
                  <option value="api_key">API key</option>
                  <option value="bearer">Bearer token</option>
                  <option value="oauth2">OAuth 2.0</option>
                  <option value="none">No authentication</option>
                </select>

                <label>WHAT SHOULD THE INTEGRATION DO?</label>

                <textarea
                  value={description}
                  onChange={(e) =>
                    setDescription(e.target.value)
                  }
                  rows={3}
                />

                <button
                  className="primary full"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <RefreshCw className="spin" size={16} />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      Generate integration code
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>

                <p className="micro">
                  <LockKeyhole size={12} />
                  Credentials are not requested in this prototype.
                  Never paste production secrets here.
                </p>
              </form>
            </section>

            {/* GENERATED OUTPUT */}
            <section className="panel output">
              <div className="panelhead outputhead">
                <div>
                  <div className="eyebrow">YOUR WORKSPACE</div>

                  <h2>
                    {active
                      ? active.name + " integration"
                      : "Generated integration"}
                  </h2>

                  <p>
                    {active
                      ? "Review the generated client and validate it before approval."
                      : "Your generated API client will appear here."}
                  </p>
                </div>

                {active && status(active.status)}
              </div>

              {active ? (
                <>
                  {/* TABS */}
                  <div className="tabs">
                    <button
                      className={tab === "code" ? "selected" : ""}
                      onClick={() => setTab("code")}
                    >
                      <Code2 size={15} />
                      Code
                    </button>

                    <button
                      className={tab === "test" ? "selected" : ""}
                      onClick={() => setTab("test")}
                    >
                      <FlaskConical size={15} />
                      Validation

                      {active.test && (
                        <span className="count">
                          {active.test.passed}/{active.test.total}
                        </span>
                      )}
                    </button>

                    <button
                      className={tab === "info" ? "selected" : ""}
                      onClick={() => setTab("info")}
                    >
                      <Database size={15} />
                      Details
                    </button>
                  </div>

                  {/* CODE TAB */}
                  {tab === "code" ? (
                    <>
                      {/* FILE EXPLORER HEADER */}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                          padding: 12,
                          background: "#172033",
                          color: "white",
                        }}
                      >
                        <span>
                          Project Explorer ·{" "}
                          {Object.keys(projectFiles).length} files
                        </span>

                        <button
                          className="secondary"
                          onClick={downloadZip}
                          disabled={
                            Object.keys(projectFiles).length === 0
                          }
                        >
                          <Download size={15} />
                          Download ZIP
                        </button>
                      </div>

                      {/* FILE EXPLORER AND EDITOR */}
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "190px minmax(0, 1fr)",
                          border: "1px solid #30394a",
                          minHeight: 360,
                        }}
                      >
                        {/* FILE LIST */}
                        <div
                          style={{
                            background: "#172033",
                            padding: 10,
                            color: "white",
                            overflowY: "auto",
                          }}
                        >
                          <b>EXPLORER</b>

                          {Object.keys(projectFiles).length === 0 ? (
                            <p
                              style={{
                                fontSize: 12,
                                color: "#aab4c5",
                              }}
                            >
                              No files available.
                            </p>
                          ) : (
                            Object.keys(projectFiles).map((file) => (
                              <button
                                key={file}
                                onClick={() =>
                                  setSelectedFile(file)
                                }
                                style={{
                                  display: "block",
                                  width: "100%",
                                  textAlign: "left",
                                  padding: 7,
                                  marginTop: 4,
                                  background:
                                    selectedFile === file
                                      ? "#34435b"
                                      : "transparent",
                                  color: "white",
                                  border: 0,
                                  cursor: "pointer",
                                  overflowWrap: "anywhere",
                                }}
                              >
                                <FileCode2 size={13} />
                                {" "}{file}
                              </button>
                            ))
                          )}
                        </div>

                        {/* MONACO EDITOR */}
                        <div style={{ minWidth: 0 }}>
                          <div className="editorbar">
                            <span>
                              <FileCode2 size={14} />
                              {" "}{selectedFile || "Select a file"}
                            </span>

                            <span>
                              {selectedFile.endsWith(".json")
                                ? "JSON"
                                : selectedFile.endsWith(".md")
                                  ? "Markdown"
                                  : "TypeScript / Text"}
                            </span>
                          </div>

                          <Editor
                            height="360px"
                            language={
                              selectedFile.endsWith(".ts") ||
                              selectedFile.endsWith(".tsx")
                                ? "typescript"
                                : selectedFile.endsWith(".json")
                                  ? "json"
                                  : selectedFile.endsWith(".md")
                                    ? "markdown"
                                    : "plaintext"
                            }
                            theme="vs-dark"
                            value={
                              selectedFile
                                ? projectFiles[selectedFile] || ""
                                : ""
                            }
                            onChange={(value) => {
                              if (!selectedFile) return;

                              setProjectFiles((previous) => ({
                                ...previous,
                                [selectedFile]: value || "",
                              }));
                            }}
                            options={{
                              minimap: {
                                enabled: false,
                              },
                              fontSize: 12,
                              scrollBeyondLastLine: false,
                              wordWrap: "on",
                              padding: {
                                top: 14,
                              },
                              readOnly: !selectedFile,
                            }}
                          />
                        </div>
                      </div>

                      {/* SAVE AND DOWNLOAD ACTIONS */}
                      <div className="editoractions">
                        <span className="micro">
                          Edit files and save your project.
                        </span>

                        <button
                          className="primary"
                          onClick={saveFiles}
                          disabled={
                            Object.keys(projectFiles).length === 0
                          }
                        >
                          Save all files
                        </button>
                      </div>
                    </>
                  ) : tab === "test" ? (
                    /* VALIDATION TAB */
                    <div className="testbody">
                      {active.test ? (
                        <>
                          <div className="testsummary">
                            <b>
                              {active.test.passedAll
                                ? "Validation checks passed"
                                : "Review required"}
                            </b>

                            <span>
                              {active.test.passed}/{active.test.total}{" "}
                              checks passed
                            </span>
                          </div>

                          {active.test.checks.map(
                            (c: any, index: number) => (
                              <div
                                className="checkrow"
                                key={index}
                              >
                                <span
                                  className={
                                    c.pass
                                      ? "checkyes"
                                      : "checkno"
                                  }
                                >
                                  {c.pass ? (
                                    <CheckCircle2 size={17} />
                                  ) : (
                                    <Activity size={17} />
                                  )}
                                </span>

                                <div>
                                  <b>{c.name}</b>
                                  <small>{c.detail}</small>
                                </div>

                                <span
                                  className={
                                    c.pass ? "pass" : "fail"
                                  }
                                >
                                  {c.pass ? "PASS" : "REVIEW"}
                                </span>
                              </div>
                            )
                          )}

                          <p className="warning">
                            Static checks only. This prototype does
                            not run generated code in an isolated
                            container or call the provider API.
                          </p>
                        </>
                      ) : (
                        <div className="empty">
                          <FlaskConical size={25} />
                          <b>No validation run yet</b>

                          <p>
                            Run the static validation checks to
                            inspect the generated code.
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* DETAILS TAB */
                    <div className="details">
                      <p>
                        <b>Documentation</b>
                        <a
                          href={active.docsUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {active.docsUrl}
                        </a>
                      </p>

                      <p>
                        <b>Authentication</b>
                        {active.authType}
                      </p>

                      <p>
                        <b>Generation mode</b>
                        {active.mode}
                      </p>

                      <p>
                        <b>AI note</b>
                        {active.note}
                      </p>
                    </div>
                  )}

                  {/* VALIDATE AND APPROVE */}
                  <div className="bottomactions">
                    <button
                      className="secondary"
                      onClick={test}
                      disabled={busy}
                    >
                      <FlaskConical size={15} />
                      Run validation
                    </button>

                    <button
                      className="primary"
                      onClick={deploy}
                      disabled={
                        busy || !active.test?.passedAll
                      }
                    >
                      <ShieldCheck size={15} />
                      Approve for production
                    </button>
                  </div>
                </>
              ) : (
                /* EMPTY OUTPUT */
                <div className="empty large">
                  <div className="emptyart">
                    <Code2 size={30} />
                    <Sparkles size={17} />
                  </div>

                  <b>Ready when you are</b>

                  <p>
                    Configure an application to generate its API
                    client, authentication, pagination and error
                    handling.
                  </p>

                  <div className="featurechips">
                    <span>
                      <Code2 size={13} />
                      API client
                    </span>

                    <span>
                      <KeyRound size={13} />
                      Auth setup
                    </span>

                    <span>
                      <RefreshCw size={13} />
                      Pagination
                    </span>

                    <span>
                      <Terminal size={13} />
                      Logging
                    </span>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* NOTICE */}
          {notice && (
            <div
              className="notice"
              onClick={() => setNotice("")}
            >
              {notice}
              <span>×</span>
            </div>
          )}

          {/* LIVE CALENDLY CONNECTION */}
          <section
            className="panel"
            style={{
              marginTop: 22,
              padding: 22,
            }}
          >
            <div className="panelhead">
              <div className="headingicon">
                <KeyRound size={18} />
              </div>

              <div style={{ flex: 1 }}>
                <h2>Live Calendly connection</h2>

                <p>
                  Connect an actual Calendly account with OAuth
                  2.1 + PKCE. No token needs to be pasted into the
                  browser.
                </p>
              </div>

              {calStatus.connected ? (
                <span className="pill green">Connected</span>
              ) : (
                <span className="pill amber">Not connected</span>
              )}
            </div>

            {!calStatus.configured && (
              <div
                className="warning"
                style={{ marginTop: 14 }}
              >
                OAuth app credentials are not configured yet.
                Create a Calendly OAuth app and add its Client ID
                and Client Secret to{" "}
                <code>server/.env</code>. Redirect URI:{" "}
                <b>
                  {calStatus.redirectUri ||
                    "http://localhost:4000/api/calendly/oauth/callback"}
                </b>
              </div>
            )}

            <div
              style={{
                display: "flex",
                gap: 10,
                flexWrap: "wrap",
                marginTop: 16,
              }}
            >
              {!calStatus.connected ? (
                <button
                  className="primary"
                  disabled={!calStatus.configured}
                  onClick={() =>
                    (window.location.href =
                      API + "/calendly/oauth/start")
                  }
                >
                  <KeyRound size={15} />
                  Connect Calendly account
                </button>
              ) : (
                <>
                  <button
                    className="secondary"
                    disabled={calBusy}
                    onClick={() => loadCalendly("/calendly/me")}
                  >
                    Fetch my profile
                  </button>

                  <button
                    className="secondary"
                    disabled={calBusy}
                    onClick={() =>
                      loadCalendly(
                        "/calendly/events?count=20"
                      )
                    }
                  >
                    Fetch scheduled events
                  </button>

                  <button
                    className="secondary"
                    onClick={async () => {
                      await fetch(API + "/calendly/disconnect", {
                        method: "POST",
                      });

                      setCalStatus({
                        ...calStatus,
                        connected: false,
                      });

                      setCalData(null);
                      setNotice("Calendly disconnected.");
                    }}
                  >
                    Disconnect
                  </button>
                </>
              )}
            </div>

            {calStatus.connected && (
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  marginTop: 12,
                  flexWrap: "wrap",
                }}
              >
                <input
                  aria-label="Scheduled event UUID"
                  value={inviteeEventId}
                  onChange={(e) =>
                    setInviteeEventId(e.target.value)
                  }
                  placeholder="Scheduled event UUID for invitees"
                  style={{
                    flex: "1 1 280px",
                    minWidth: 220,
                  }}
                />

                <button
                  className="secondary"
                  disabled={
                    calBusy || !inviteeEventId.trim()
                  }
                  onClick={() =>
                    loadCalendly(
                      "/calendly/events/" +
                        encodeURIComponent(
                          inviteeEventId.trim()
                        ) +
                        "/invitees"
                    )
                  }
                >
                  Fetch event invitees
                </button>
              </div>
            )}

            {calData && (
              <pre
                style={{
                  marginTop: 16,
                  padding: 16,
                  background: "#101827",
                  color: "#dbeafe",
                  borderRadius: 10,
                  maxHeight: 260,
                  overflow: "auto",
                  fontSize: 12,
                }}
              >
                {JSON.stringify(calData, null, 2)}
              </pre>
            )}

            <p className="micro" style={{ marginTop: 12 }}>
              Read-only demo integration: profile, scheduled
              events and event invitees. API access depends on
              the scopes granted and your Calendly account
              permissions.
            </p>
          </section>

          {/* RECENT INTEGRATIONS */}
          <section className="recent">
            <div className="recenthead">
              <div>
                <h2>Recent integrations</h2>
                <p>
                  Manage your generated integration projects.
                </p>
              </div>

              <button
                className="textbutton"
                onClick={refresh}
              >
                View all <ArrowRight size={14} />
              </button>
            </div>

            {items.length ? (
              items.map((x) => (
                <button
                  className="integrationrow"
                  key={x.id}
                  onClick={() => openIntegration(x)}
                >
                  <div className="appicon">
                    {x.name.slice(0, 1).toUpperCase()}
                  </div>

                  <div className="integrationname">
                    <b>{x.name}</b>
                    <small>{x.docsUrl}</small>
                  </div>

                  {status(x.status)}
                  <ArrowRight size={16} />
                </button>
              ))
            ) : (
              <div className="noitems">
                No integrations yet. Generate your first integration
                above.
              </div>
            )}
          </section>

          {/* FOOTER */}
          <footer>
            <span>
              © 2026 CloudEagle · Integration Builder prototype
            </span>

            <span>
              <LockKeyhole size={12} />
              Security-first workflow
            </span>
          </footer>
        </div>
      </main>
    </div>
  );
}
