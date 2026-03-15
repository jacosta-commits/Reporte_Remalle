-- Flat query on ZENTRIK database (RCN_REM_* tables)
-- Worker names are fetched separately from APPSHEET001 and joined in Node.js
SELECT
    p.partecod,
    LTRIM(RTRIM(s.tracod))                       AS tracod_clean,
    p.otcod,
    p.lotcod,
    s.turnum,
    p.fecins                                     AS fec_envio,
    CONVERT(varchar(10), p.fecins, 103)          AS fecha_registro,
    CONVERT(varchar(8),  p.fecins, 108)          AS hora_registro,
    sr.rolcod,

    d.detcod,
    CASE WHEN d.detcod IS NULL THEN NULL
         ELSE COALESCE(f.desfal, '(SIN NOMBRE FALLA)')
    END                                          AS nombre_falla,
    f.tipfal                                     AS tipfal,
    d.cantidad                                   AS cantidad_falla,

    ROW_NUMBER() OVER (
        PARTITION BY p.partecod
        ORDER BY d.detcod
    )                                            AS rn

FROM dbo.RCN_REM_SESION s
INNER JOIN dbo.RCN_REM_SESION_ROL sr
    ON sr.sescod = s.sescod AND sr.srolstd = 1
INNER JOIN dbo.RCN_REM_PARTE p
    ON p.srolcod = sr.srolcod AND p.parstd = 1
LEFT JOIN dbo.RCN_REM_PARTE_DET d
    ON d.partecod = p.partecod AND d.detstd = 1
LEFT JOIN dbo.RCN_REM_FALLA f
    ON f.codfal = d.codfal
WHERE
    s.sesstd = 1
    AND (@Rol IS NULL OR sr.rolcod = @Rol)
    AND (@Turno IS NULL OR s.turnum = @Turno)
    AND (
        @TrabajadorCod IS NULL
        OR s.tracod = @TrabajadorCod
        OR LTRIM(RTRIM(s.tracod)) = @TrabajadorCod
    )
    AND (@Lote IS NULL OR p.lotcod = @Lote)
    AND (@OT IS NULL OR p.otcod = @OT)
    AND (@FecDesde IS NULL OR p.fecins >= @FecDesde)
    AND (@FecHasta IS NULL OR p.fecins <  @FecHasta)
ORDER BY p.fecins DESC, p.partecod, d.detcod
OPTION (RECOMPILE);
