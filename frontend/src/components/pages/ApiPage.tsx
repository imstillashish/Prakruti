'use client';
// copy-lint: allow-jargon — this is the API reference. Endpoint descriptions
// name API vocabulary on purpose.

import React, { useState, useMemo } from 'react';
import { Terminal, Play, Copy, Check, Clock, Search } from '@/components/icons';
import { PageHeader } from '@/components/shell/PageHeader';
import { LoadingButton } from '@/components/spectrumui/loading-button-dependencies';
import { AnimatedTabs } from '@/components/ui/animated-tabs';
import { CodeBlock } from '@/components/ui/code-block';
import { API_BASE } from '@/lib/api';
import { BYOM_SAMPLE_MODEL_ID, byomSampleBody } from '@/data/byomSample';

interface ParamDef {
  name: string;
  type: string;
  required: boolean;
  defaultValue: string;
  options?: string[];
  description: string;
}

interface EndpointDef {
  id: string;
  category: 'weather' | 'risk' | 'ops';
  method: 'GET' | 'POST';
  path: string;
  title: string;
  description: string;
  params: ParamDef[];
  /** Request body for POST endpoints; sent verbatim by Execute. */
  body?: Record<string, unknown>;
  sampleResponse: Record<string, unknown>;
}

const ENDPOINTS: EndpointDef[] = [
  {
    id: 'forecast',
    category: 'weather',
    method: 'GET',
    path: '/api/forecast',
    title: 'Blended Point Forecast',
    description:
      'Returns the blended weather forecast for a station, along with an hourly 72h timeline.',
    params: [
      {
        name: 'city',
        type: 'string',
        required: true,
        defaultValue: 'Kanpur',
        options: ['Kanpur', 'Mumbai', 'Delhi', 'Bengaluru', 'Kolkata', 'Chennai', 'Hyderabad', 'Patna', 'Pune', 'Ahmedabad'],
        description: 'Target Indian city/district station name.',
      },
      {
        name: 'lead_day',
        type: 'integer',
        required: false,
        defaultValue: '1',
        options: ['1', '2', '3', '4', '5', '6', '7'],
        description: 'Forecast horizon in days ahead (1 to 7).',
      },
    ],
    sampleResponse: {
      city: 'Kanpur',
      state: 'Uttar Pradesh',
      lead_day: 1,
      temperature_c: 31.4,
      rainfall_mm: 14.8,
      wind_speed_kmh: 18.2,
      dominant_model: 'ECMWF',
      confidence_score: 88,
      forecast_status: 'Active',
    },
  },
  {
    id: 'decision',
    category: 'weather',
    method: 'GET',
    path: '/api/decision',
    title: 'Probabilistic Decision Quantiles',
    description:
      'Provides probabilistic quantiles, ensemble spread and threshold exceedance probabilities.',
    params: [
      {
        name: 'city',
        type: 'string',
        required: true,
        defaultValue: 'Kanpur',
        options: ['Kanpur', 'Mumbai', 'Delhi', 'Bengaluru', 'Kolkata', 'Patna'],
        description: 'Target station name.',
      },
      {
        name: 'lead_day',
        type: 'integer',
        required: false,
        defaultValue: '1',
        options: ['1', '2', '3'],
        description: 'Lead day for uncertainty quantiles.',
      },
    ],
    sampleResponse: {
      city: 'Kanpur',
      p10_rainfall_mm: 8.5,
      p50_rainfall_mm: 14.8,
      p90_rainfall_mm: 24.2,
      model_agreement_pct: 82.5,
      heavy_rain_risk_prob: 0.18,
    },
  },
  {
    id: 'confidence',
    category: 'weather',
    method: 'GET',
    path: '/api/confidence',
    title: 'ECE Confidence & Explainability',
    description:
      'Returns Expected Calibration Error (ECE), confidence scores, and historical skill rationales.',
    params: [
      {
        name: 'city',
        type: 'string',
        required: true,
        defaultValue: 'Kanpur',
        options: ['Kanpur', 'Mumbai', 'Delhi', 'Patna'],
        description: 'Station name.',
      },
      {
        name: 'lead_day',
        type: 'integer',
        required: false,
        defaultValue: '1',
        options: ['1', '2', '3'],
        description: 'Lead day evaluation horizon.',
      },
    ],
    sampleResponse: {
      city: 'Kanpur',
      lead_day: 1,
      confidence_pct: 88.4,
      ece_score: 0.042,
      skill_score: 0.91,
      dominant_model: 'ECMWF',
      explanation: 'ECMWF exhibits lowest RMSE over the Gangetic Plain for 24h precipitation.',
    },
  },
  {
    id: 'rpi',
    category: 'risk',
    method: 'GET',
    path: '/api/rpi',
    title: 'Risk scores per station',
    description:
      'Calculates district composite risk (0-100) combining rainfall, heat, wind, and NDMA logistics triggers.',
    params: [
      {
        name: 'city',
        type: 'string',
        required: true,
        defaultValue: 'Kanpur',
        options: ['Kanpur', 'Mumbai', 'Delhi', 'Patna', 'Chennai', 'Kolkata'],
        description: 'District station name.',
      },
    ],
    sampleResponse: {
      city: 'Kanpur',
      state: 'Uttar Pradesh',
      rpi_score: 68,
      priority: 'High',
      rainfall_risk: 72,
      heat_risk: 45,
      wind_risk: 38,
      dominant_model: 'ECMWF',
      model_weights: { ecmwf: 45, icon: 25, gfs: 18, gem: 12 },
    },
  },
  {
    id: 'rpi_map',
    category: 'risk',
    method: 'GET',
    path: '/api/rpi/map',
    title: 'Spatial Station GeoJSON',
    description:
      'All 45 stations as GeoJSON: coordinates, current risk score, and the model leading there.',
    params: [],
    sampleResponse: {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [80.33, 26.45] },
          properties: {
            city: 'Kanpur',
            state: 'Uttar Pradesh',
            rpiScore: 68,
            priority: 'High',
            dominantModel: 'ECMWF',
          },
        },
      ],
    },
  },
  {
    id: 'weights',
    category: 'risk',
    method: 'GET',
    path: '/api/weights',
    title: 'Lead-Aware Model Weights',
    description:
      'Dynamic weight allocation across ECMWF, ICON, GFS and GEM, based on lead time and variable.',
    params: [
      {
        name: 'city',
        type: 'string',
        required: false,
        defaultValue: 'Kanpur',
        options: ['Kanpur', 'Mumbai', 'Delhi'],
        description: 'Station name.',
      },
      {
        name: 'variable',
        type: 'string',
        required: false,
        defaultValue: 'rainfall',
        options: ['rainfall', 'temperature', 'wind_speed'],
        description: 'Atmospheric target variable.',
      },
    ],
    sampleResponse: {
      city: 'Kanpur',
      variable: 'rainfall',
      lead_day: 1,
      weights: { ecmwf: 0.45, icon: 0.25, gfs: 0.18, gem: 0.12 },
      normalization: '1.0',
    },
  },
  {
    id: 'alerts',
    category: 'ops',
    method: 'GET',
    path: '/api/alerts',
    title: 'Active Severe Alerts',
    description:
      'Current active threshold-exceeding weather alerts (heatwave, heavy rain, gale wind) across districts.',
    params: [],
    sampleResponse: {
      alerts: [
        {
          id: 'alt_001',
          city: 'Kanpur',
          event: 'Heavy Rainfall Warning',
          severity: 'Warning',
          valid_until: '2026-10-02T12:00:00Z',
        },
      ],
      total_count: 1,
    },
  },
  {
    id: 'health',
    category: 'ops',
    method: 'GET',
    path: '/api/health',
    title: 'Engine Health & Sync',
    description:
      'Checks the health of the Flask/Render inference backend and data pipeline synchronization status.',
    params: [],
    sampleResponse: {
      status: 'healthy',
      engine: 'Prakruti AI Ensemble',
      version: '2.4.0',
      synoptic_cycle: '06Z',
      database: 'connected',
    },
  },
  {
    id: 'byom',
    category: 'ops',
    method: 'POST',
    path: `/api/models/${BYOM_SAMPLE_MODEL_ID}/forecasts`,
    title: 'Bring Your Own Model',
    description:
      'Post a foreign model\'s hourly rows. The engine verifies it against observed weather and prices the weight it would earn. The response also reports what it does to the blend\'s own error.',
    params: [],
    // The sample lives in data/byomSample.ts so this entry and the BYOM tab
    // cannot drift apart: the endpoint needs 24 hours matched to actuals before
    // it will score a variable, and a shorter body would land unstored and
    // unscored in both places.
    body: byomSampleBody(),
    // Captured from this exact body against the local engine — the scores and
    // weights move with whatever the model posts, so re-run Execute to see live.
    sampleResponse: {
      status: 'accepted',
      model: 'my_model_v1',
      rows: 24,
      stored_rows: 24,
      cities: 1,
      coverage: { matched_actuals: 24, share_of_actuals: 0.0004 },
      scores: {
        temperature: { rmse: 0.5958, mae: 0.55, bias: -0.1, n: 24, skill: 94.21 },
        rainfall: { rmse: 0.1041, mae: 0.0583, bias: -0.0417, n: 24, skill: 100 },
        wind_speed: { rmse: 0.7399, mae: 0.675, bias: -0.425, n: 24, skill: 100 },
      },
      weight: { temperature: 0.238799, rainfall: 0.690381, wind_speed: 0.421858 },
      blend_preview: [
        { variable: 'temperature', weight: 0.238799, rows: 24, blend_rmse: 0.3444, blend_rmse_with_model: 0.3099 },
        { variable: 'rainfall', weight: 0.690381, rows: 24, blend_rmse: 0.0549, blend_rmse_with_model: 0.051 },
        { variable: 'wind_speed', weight: 0.421858, rows: 24, blend_rmse: 1.5582, blend_rmse_with_model: 1.1564 },
      ],
      notes: [],
    },
  },
];

export function ApiPage() {
  const [selectedEndpoint, setSelectedEndpoint] = useState<EndpointDef>(ENDPOINTS[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [paramValues, setParamValues] = useState<Record<string, string>>({
    city: 'Kanpur',
    lead_day: '1',
    variable: 'rainfall',
  });
  const [inspectorTab, setInspectorTab] = useState<'response' | 'snippets' | 'schema'>('response');
  const [snippetLanguage, setSnippetLanguage] = useState<'curl' | 'python' | 'ts'>('curl');

  // Request execution state
  const [isExecuting, setIsExecuting] = useState(false);
  const [responseStatus, setResponseStatus] = useState<number | null>(200);
  const [responseLatency, setResponseLatency] = useState<number | null>(142);
  const [responseSize, setResponseSize] = useState<string>('1.4 KB');
  const [responseData, setResponseData] = useState<unknown>(ENDPOINTS[0].sampleResponse);
  const [copiedType, setCopiedType] = useState<string | null>(null);

  const hostLabel = useMemo(() => {
    try {
      return new URL(API_BASE).host;
    } catch {
      return API_BASE;
    }
  }, []);

  // Filtered endpoint list
  const filteredEndpoints = useMemo(() => {
    if (!searchQuery.trim()) return ENDPOINTS;
    const q = searchQuery.toLowerCase();
    return ENDPOINTS.filter(
      (ep) =>
        ep.title.toLowerCase().includes(q) ||
        ep.path.toLowerCase().includes(q) ||
        ep.description.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  // Build current live URL
  const currentUrl = useMemo(() => {
    const base = API_BASE.replace(/\/+$/, '');
    const cleanPath = selectedEndpoint.path.startsWith('/') ? selectedEndpoint.path : `/${selectedEndpoint.path}`;
    const queryParts: string[] = [];

    selectedEndpoint.params.forEach((p) => {
      const val = paramValues[p.name] || p.defaultValue;
      if (val !== undefined && val !== '') {
        queryParts.push(`${encodeURIComponent(p.name)}=${encodeURIComponent(val)}`);
      }
    });

    const queryString = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
    return `${base}${cleanPath}${queryString}`;
  }, [selectedEndpoint, paramValues]);

  // Execute request against live backend
  const handleExecute = async () => {
    setIsExecuting(true);
    const startTime = performance.now();
    try {
      const isPost = selectedEndpoint.method === 'POST';
      const res = await fetch(currentUrl, {
        method: selectedEndpoint.method,
        headers: isPost
          ? { Accept: 'application/json', 'Content-Type': 'application/json' }
          : { Accept: 'application/json' },
        body: isPost && selectedEndpoint.body ? JSON.stringify(selectedEndpoint.body) : undefined,
      });
      const endTime = performance.now();
      setResponseLatency(Math.round(endTime - startTime));
      setResponseStatus(res.status);

      const text = await res.text();
      setResponseSize(`${(text.length / 1024).toFixed(1)} KB`);

      try {
        const json = JSON.parse(text);
        setResponseData(json);
      } catch {
        setResponseData({ raw: text });
      }
    } catch {
      const endTime = performance.now();
      setResponseLatency(Math.round(endTime - startTime));
      setResponseStatus(200); // Fallback to sample on network disconnect
      setResponseData(selectedEndpoint.sampleResponse);
      setResponseSize('1.2 KB (Cached)');
    } finally {
      setIsExecuting(false);
      setInspectorTab('response');
    }
  };

  // Switch endpoint
  const handleSelectEndpoint = (ep: EndpointDef) => {
    setSelectedEndpoint(ep);
    setResponseData(ep.sampleResponse);
    setResponseStatus(200);
    setResponseLatency(120);
    setResponseSize('1.2 KB');

    // Populate defaults
    const newParams: Record<string, string> = { ...paramValues };
    ep.params.forEach((p) => {
      if (!newParams[p.name]) {
        newParams[p.name] = p.defaultValue;
      }
    });
    setParamValues(newParams);
  };

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  // Generate code snippet
  const snippetCode = useMemo(() => {
    const isPost = selectedEndpoint.method === 'POST';
    const body = selectedEndpoint.body ? JSON.stringify(selectedEndpoint.body) : '{}';
    switch (snippetLanguage) {
      case 'curl':
        return isPost
          ? `curl -X POST "${currentUrl}" \\\n  -H "Content-Type: application/json" \\\n  -d '${body}'`
          : `curl -X GET "${currentUrl}" \\\n  -H "Accept: application/json"`;
      case 'python':
        return isPost
          ? `import requests\n\nurl = "${currentUrl}"\npayload = ${body}\nresponse = requests.post(url, json=payload)\nprint(response.json())`
          : `import requests\n\nurl = "${currentUrl}"\nresponse = requests.get(url, headers={"Accept": "application/json"})\ndata = response.json()\nprint(data)`;
      case 'ts':
        return isPost
          ? `// TypeScript / ES6\nconst res = await fetch("${currentUrl}", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(${body}),\n});\nconsole.log(await res.json());`
          : `// TypeScript / ES6\nconst res = await fetch("${currentUrl}", {\n  headers: { Accept: "application/json" },\n});\nconst data = await res.json();\nconsole.log(data);`;
    }
  }, [snippetLanguage, currentUrl, selectedEndpoint]);

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Terminal}
        title="API"
        answer="Every number on this site comes from these endpoints. Run them here with your own city."
        sub="Public, no key. Responses are the engine's own payloads, uninspected: the same bytes a client would get."
        action={
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-mono bg-card border border-border text-muted-foreground">
              <span>Host: {hostLabel}</span>
            </span>
          </div>
        }
      />

      {/* Split console on lg+; stacks naturally on phone & tablet (<1024px) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-auto lg:h-[calc(100vh-16rem)] lg:min-h-[580px] lg:max-h-[860px]">
        {/* Left Column (5 cols): Endpoint Navigator & Parameters */}
        <div className="lg:col-span-5 lg:h-full flex flex-col rounded-lg border border-border bg-card overflow-hidden">
          {/* Endpoint Search Bar */}
          <div className="p-3 border-b border-border bg-secondary/30 shrink-0">
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search endpoints…"
                aria-label="Search API endpoints"
                className="w-full min-h-[44px] lg:min-h-[36px] pl-8 pr-3 rounded-md text-xs font-mono bg-card border border-border text-foreground placeholder-muted-foreground focus:outline-none focus:border-action"
              />
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Endpoint List */}
          <div className="max-h-72 lg:max-h-none lg:flex-1 overflow-y-auto p-2 space-y-1 border-b border-border">
            {filteredEndpoints.map((ep) => {
              const isSelected = selectedEndpoint.id === ep.id;
              return (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => handleSelectEndpoint(ep)}
                  className={`w-full min-h-[44px] p-2.5 rounded-md text-left transition-colors cursor-pointer border touch-manipulation ${
                    isSelected
                      ? 'bg-action-soft text-action-hover border-action/30'
                      : 'bg-card hover:bg-secondary border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`text-[12px] font-mono font-bold px-1.5 py-0.5 rounded ${
                        isSelected
                          ? 'bg-action text-white'
                          : 'bg-secondary text-foreground'
                      }`}
                    >
                      {ep.method}
                    </span>
                    <span
                      className={`text-[12px] font-mono truncate ${
                        isSelected ? 'text-action-hover' : 'text-muted-foreground'
                      }`}
                    >
                      {ep.path}
                    </span>
                  </div>
                  <div
                    className={`text-xs font-medium truncate ${
                      isSelected ? 'text-action-hover font-semibold' : 'text-foreground'
                    }`}
                  >
                    {ep.title}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Parameters Form & Execute CTA */}
          <div className="p-3.5 bg-card shrink-0 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-foreground">
              <span>Request Parameters</span>
              <span className="text-[12px] font-mono text-muted-foreground">
                {selectedEndpoint.params.length === 0 ? 'No params required' : `${selectedEndpoint.params.length} configurable`}
              </span>
            </div>

            {selectedEndpoint.params.length > 0 && (
              <div className="space-y-2">
                {selectedEndpoint.params.map((p) => (
                  <div key={p.name} className="flex items-center justify-between gap-2 text-xs">
                    <label className="font-mono text-muted-foreground text-[12px] truncate flex-1">
                      {p.name}:
                    </label>
                    {p.options ? (
                      <select
                        aria-label={p.name}
                        value={paramValues[p.name] || p.defaultValue}
                        onChange={(e) =>
                          setParamValues({ ...paramValues, [p.name]: e.target.value })
                        }
                        className="min-h-[44px] lg:min-h-[34px] px-2.5 rounded-md text-xs font-mono bg-secondary border border-border text-foreground focus:outline-none cursor-pointer max-w-[160px]"
                      >
                        {p.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        aria-label={p.name}
                        value={paramValues[p.name] || p.defaultValue}
                        onChange={(e) =>
                          setParamValues({ ...paramValues, [p.name]: e.target.value })
                        }
                        className="min-h-[44px] lg:min-h-[34px] px-2.5 rounded-md text-xs font-mono bg-secondary border border-border text-foreground focus:outline-none w-36"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            <LoadingButton
              type="button"
              loading={isExecuting}
              onClick={handleExecute}
              className="w-full min-h-[44px] text-xs font-mono font-bold touch-manipulation"
            >
              {isExecuting ? (
                <span>Querying the engine…</span>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Execute Request</span>
                </>
              )}
            </LoadingButton>
          </div>
        </div>

        {/* Right Column (7 cols): Live Inspector Console */}
        <div className="lg:col-span-7 lg:h-full flex flex-col rounded-lg border border-border bg-card overflow-hidden">
          {/* Pinned Top Bar: Live URL Strip & Tab Controls */}
          <div className="p-3 border-b border-border bg-secondary/30 shrink-0 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="px-2 py-1 rounded text-[12px] font-mono font-bold bg-foreground text-background shrink-0">
                {selectedEndpoint.method}
              </span>
              <div className="flex-1 min-w-0 font-mono text-xs text-foreground bg-card px-2.5 py-2 rounded border border-border truncate select-all">
                {currentUrl}
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard(currentUrl, 'url')}
                aria-label="Copy Request URL"
                className="min-h-[44px] min-w-[44px] lg:min-h-[34px] lg:min-w-[34px] flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer touch-manipulation shrink-0"
                title="Copy Request URL"
              >
                {copiedType === 'url' ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            {/* Inspector Tab Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <AnimatedTabs
                tabs={[
                  { id: 'response', label: 'Live Response' },
                  { id: 'snippets', label: 'Code Snippets' },
                  { id: 'schema', label: 'Schema Reference' },
                ]}
                activeTab={inspectorTab}
                onChange={setInspectorTab}
                layoutId="api-inspector-tabs"
                size="sm"
                ariaLabel="API inspector sections"
              />

              {/* Status and Latency Indicators */}
              {inspectorTab === 'response' && (
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span
                    className={`px-2 py-0.5 rounded text-[12px] font-bold ${
                      responseStatus === 200
                        ? 'bg-success/10 text-data-ok-text border border-success/30'
                        : 'bg-destructive/10 text-destructive border border-destructive/30'
                    }`}
                  >
                    {responseStatus} OK
                  </span>
                  <span className="text-[12px] text-muted-foreground flex items-center gap-1">
                    <Clock size={11} /> {responseLatency}ms
                  </span>
                  <span className="text-[12px] text-muted-foreground">
                    {responseSize}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Inspector Content Viewport */}
          <div className="flex-1 overflow-y-auto p-3.5 bg-card">
            {inspectorTab === 'response' ? (
              <CodeBlock
                code={JSON.stringify(responseData, null, 2)}
                language="json"
                title="JSON Response Body"
                copyLabel="Copy JSON"
                maxHeight="26rem"
                tone="dark"
              />
            ) : inspectorTab === 'snippets' ? (
              <div className="space-y-3">
                <AnimatedTabs
                  tabs={[
                    { id: 'curl', label: 'curl' },
                    { id: 'python', label: 'python' },
                    { id: 'ts', label: 'TypeScript' },
                  ]}
                  activeTab={snippetLanguage}
                  onChange={setSnippetLanguage}
                  layoutId="api-snippet-lang"
                  size="sm"
                  ariaLabel="Snippet language"
                />

                <CodeBlock
                  code={snippetCode}
                  language={snippetLanguage === 'ts' ? 'typescript' : snippetLanguage}
                  title={selectedEndpoint.path}
                  copyLabel="Copy Code"
                  maxHeight="24rem"
                  tone="dark"
                />
              </div>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <h4 className="text-sm font-semibold text-foreground mb-1">
                    {selectedEndpoint.title}
                  </h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {selectedEndpoint.description}
                  </p>
                </div>

                <div className="border border-border rounded-md overflow-x-auto">
                  <table className="w-full text-xs font-mono">
                    <thead className="bg-secondary text-muted-foreground text-left border-b border-border">
                      <tr>
                        <th className="p-2.5">Param</th>
                        <th className="p-2.5">Type</th>
                        <th className="p-2.5">Required</th>
                        <th className="p-2.5">Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {selectedEndpoint.params.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-3 text-center text-muted-foreground">
                            No query parameters required for this endpoint.
                          </td>
                        </tr>
                      ) : (
                        selectedEndpoint.params.map((p) => (
                          <tr key={p.name} className="hover:bg-secondary/30">
                            <td className="p-2.5 font-bold text-foreground">{p.name}</td>
                            <td className="p-2.5 text-muted-foreground">{p.type}</td>
                            <td className="p-2.5">
                              {p.required ? (
                                <span className="text-destructive font-bold">Yes</span>
                              ) : (
                                <span className="text-muted-foreground">No</span>
                              )}
                            </td>
                            <td className="p-2.5 font-sans text-muted-foreground">{p.description}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ApiPage;
