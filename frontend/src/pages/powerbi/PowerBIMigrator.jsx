import React, { useState, useRef } from 'react';
import * as pbi from 'powerbi-client';
import * as pbiAuthoring from 'powerbi-report-authoring';

const PowerBIMigrator = ({ 
  sourceJson, 
  workspaceId, 
  datasetId, 
  apiBaseUrl = 'http://localhost:8000' 
}) => {
  const reportContainerRef = useRef(null);
  const reportInstanceRef = useRef(null);

  const [isMigrating, setIsMigrating] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState(null);

  /**
   * 1. Primary trigger to execute full migration API pipeline
   */
  const handleStartMigration = async () => {
    setIsMigrating(true);
    setError(null);
    setStatusMessage('Calling migration pipeline & mapping visual schemas...');

    try {
      // Direct call to full migration API endpoint
      const response = await fetch(`${apiBaseUrl}/powerbi/migrate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_json: sourceJson,
          workspace_id: workspaceId,
          dataset_id: datasetId,
        }),
      });

      if (!response.ok) {
        throw new Error(`API migration error: ${response.statusText}`);
      }

      const data = await response.json();
      const { report_id, embed_url, embed_token, visual_schema } = data;

      setStatusMessage('Report created. Initializing Power BI Edit Session...');
      await embedAndRenderReport(report_id, embed_url, embed_token, visual_schema);
    } catch (err) {
      console.error('Migration execution failed:', err);
      setError(err.message || 'Migration pipeline execution failed.');
      setIsMigrating(false);
    }
  };

  /**
   * 2. Embed Power BI report in Edit mode & attach Authoring SDK logic
   */
  const embedAndRenderReport = async (reportId, embedUrl, accessToken, visualSchema) => {
    const embedConfig = {
      type: 'report',
      id: reportId,
      embedUrl: embedUrl,
      accessToken: accessToken,
      tokenType: pbi.models.TokenType.Embed,
      permissions: pbi.models.Permissions.All,
      viewMode: pbi.models.ViewMode.Edit, // Edit mode required to inject visuals dynamically
      settings: {
        panes: {
          filters: { visible: true },
          pageNavigation: { visible: true },
        },
      },
    };

    const powerbi = new pbi.service.Service(
      pbi.factories.hpmFactory,
      pbi.factories.wpmpFactory,
      pbi.factories.routerFactory
    );

    // Reset pre-existing container instances
    powerbi.reset(reportContainerRef.current);

    const report = powerbi.embed(reportContainerRef.current, embedConfig);
    reportInstanceRef.current = report;

    // Trigger visual dynamic injection once report finishes base render
    report.on('rendered', async () => {
      try {
        setStatusMessage('Injecting dynamic visuals via Power BI Authoring SDK...');
        await injectVisualsFromSchema(report, visualSchema);
        setStatusMessage('Migration successfully completed!');
      } catch (authoringErr) {
        console.error('Visual injection failed:', authoringErr);
        setError('Report loaded, but failed to construct dynamic visuals.');
      } finally {
        setIsMigrating(false);
      }
    });

    report.on('error', (event) => {
      console.error('Power BI Embed error:', event.detail);
      setError(`Embed Session Error: ${event.detail.detailedMessage || event.detail.message}`);
      setIsMigrating(false);
    });
  };

  /**
   * 3. Authoring SDK: Creates pages and builds visuals line-by-line
   */
  const injectVisualsFromSchema = async (report, visualSchema) => {
    if (!visualSchema || !visualSchema.visuals || visualSchema.visuals.length === 0) {
      return;
    }

    // Get primary page or create target page
    const pages = await report.getPages();
    const activePage = pages.length > 0 ? pages[0] : await report.addPage('Migrated Dashboard');

    for (const vis of visualSchema.visuals) {
      // Create individual visual item container
      const createdVisualResponse = await activePage.createVisual(vis.type, {
        x: vis.layout?.x ?? 20,
        y: vis.layout?.y ?? 20,
        width: vis.layout?.width ?? 350,
        height: vis.layout?.height ?? 250,
      });

      const visual = createdVisualResponse.visual;

      // Assign dynamic data roles (Categories, Values, Tooltips)
      if (vis.dataRoles && Array.isArray(vis.dataRoles)) {
        for (const roleMapping of vis.dataRoles) {
          await visual.addDataField(roleMapping.role, {
            table: roleMapping.table,
            column: roleMapping.column,
          });
        }
      }
    }
  };

  return (
    <div style={{ width: '100%', fontFamily: 'Segoe UI, sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '15px', gap: '15px' }}>
        <button
          onClick={handleStartMigration}
          disabled={isMigrating}
          style={{
            padding: '10px 24px',
            backgroundColor: isMigrating ? '#a6a6a6' : '#0078d4',
            color: '#ffffff',
            border: 'none',
            borderRadius: '4px',
            fontSize: '14px',
            fontWeight: 600,
            cursor: isMigrating ? 'not-allowed' : 'pointer',
            transition: 'background-color 0.2s ease',
          }}
        >
          {isMigrating ? 'Migrating Report...' : 'Run Full Migration'}
        </button>

        {statusMessage && (
          <span style={{ fontSize: '14px', color: '#323130', fontWeight: 500 }}>
            {statusMessage}
          </span>
        )}
      </div>

      {error && (
        <div
          style={{
            padding: '12px 16px',
            backgroundColor: '#fde8e8',
            color: '#a80000',
            border: '1px solid #f3b2b2',
            borderRadius: '4px',
            marginBottom: '15px',
            fontSize: '14px',
          }}
        >
          <strong>Migration Error:</strong> {error}
        </div>
      )}

      <div
        ref={reportContainerRef}
        style={{
          height: '700px',
          width: '100%',
          border: '1px solid #e1dfdd',
          borderRadius: '4px',
          backgroundColor: '#faf9f8',
        }}
      />
    </div>
  );
};

export default PowerBIMigrator;