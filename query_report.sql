 /* ============================================================
   FISA · RCN Remallado — Reporte ANCHO por PARTE (dinámico)
   Nombre trabajador desde:
   [APPSHEET001].[dbo].[VIEW_FISA_RRHH_TRABAJADOR]  (trapat + tranom)
   - Incluye PARTES aunque no tengan fallas
   ============================================================ */

SET NOCOUNT ON;

------------------------------------------------------------
-- 0) PARÁMETROS (SOLO EDITA AQUÍ)
------------------------------------------------------------
DECLARE
    @FecDesde       date        = NULL,   -- ej: '2026-02-01'
    @FecHasta       date        = NULL,   -- ej: '2026-02-14'
    @Turno          int         = NULL,   -- ej: 3
    @TrabajadorCod  varchar(30) = NULL,   -- ej: '0089'
    @Lote           varchar(50) = NULL,   -- ej: 'R261226'
    @Rol            char(2)     = NULL,   -- 'RM' o 'RV' | NULL = ambos
    @ForceRecreate  bit         = 0;      -- 1 = drop+create linked server

DECLARE
    @FecDesdeDT    datetime = CASE WHEN @FecDesde IS NULL THEN NULL ELSE CAST(@FecDesde AS datetime) END,
    @FecHastaEx    datetime = CASE WHEN @FecHasta IS NULL THEN NULL ELSE DATEADD(DAY, 1, CAST(@FecHasta AS datetime)) END,
    @TrabajadorBig bigint  = TRY_CONVERT(bigint, LTRIM(RTRIM(@TrabajadorCod)));

------------------------------------------------------------
-- 1) LINKED SERVER (34.176.119.74 / APPSHEET001)
------------------------------------------------------------
DECLARE
    @LinkedName   sysname       = N'34.176.119.74',
    @DataSrc      nvarchar(60)  = N'34.176.119.74',
    @DbRemote     sysname       = N'APPSHEET001',
    @RmtUser      nvarchar(128) = N'sa',
    @RmtPassword  nvarchar(128) = N'F1S4123$';

IF @ForceRecreate = 1 AND EXISTS (SELECT 1 FROM sys.servers WHERE name = @LinkedName)
BEGIN
    EXEC sp_dropserver @server = @LinkedName, @droplogins = 'droplogins';
END

IF NOT EXISTS (SELECT 1 FROM sys.servers WHERE name = @LinkedName)
BEGIN
    EXEC sp_addlinkedserver
        @server     = @LinkedName,
        @srvproduct = N'',
        @provider   = N'MSOLEDBSQL',
        @datasrc    = @DataSrc;

    EXEC sp_addlinkedsrvlogin
        @rmtsrvname  = @LinkedName,
        @useself     = N'False',
        @locallogin  = NULL,
        @rmtuser     = @RmtUser,
        @rmtpassword = @RmtPassword;

    EXEC sp_serveroption @LinkedName, 'data access', 'true';
    EXEC sp_serveroption @LinkedName, 'rpc', 'true';
    EXEC sp_serveroption @LinkedName, 'rpc out', 'true';
END

------------------------------------------------------------
-- 2) MÁXIMO # FALLAS POR PARTE (INCLUYE PARTES CON 0 FALLAS)
------------------------------------------------------------
DECLARE @MaxFallas int;

;WITH PartesFiltrados AS (
    SELECT p.partecod
    FROM dbo.RCN_REM_SESION s
    INNER JOIN dbo.RCN_REM_SESION_ROL sr
        ON sr.sescod = s.sescod
       AND sr.srolstd = 1
    INNER JOIN dbo.RCN_REM_PARTE p
        ON p.srolcod = sr.srolcod
       AND p.parstd = 1
    WHERE
        s.sesstd = 1
        AND (@Rol IS NULL OR sr.rolcod = @Rol)
        AND (@Turno IS NULL OR s.turnum = @Turno)
        AND (
            @TrabajadorCod IS NULL
            OR LTRIM(RTRIM(s.tracod)) = LTRIM(RTRIM(@TrabajadorCod))
            OR (@TrabajadorBig IS NOT NULL AND TRY_CONVERT(bigint, LTRIM(RTRIM(s.tracod))) = @TrabajadorBig)
        )
        AND (@Lote IS NULL OR p.lotcod = @Lote)
        AND (@FecDesdeDT IS NULL OR p.fecins >= @FecDesdeDT)
        AND (@FecHastaEx IS NULL OR p.fecins <  @FecHastaEx)
),
Conteo AS (
    SELECT
        pf.partecod,
        COUNT(d.detcod) AS cnt
    FROM PartesFiltrados pf
    LEFT JOIN dbo.RCN_REM_PARTE_DET d
        ON d.partecod = pf.partecod
       AND d.detstd = 1
    GROUP BY pf.partecod
)
SELECT @MaxFallas = MAX(cnt) FROM Conteo;

SET @MaxFallas = ISNULL(@MaxFallas, 0);
IF @MaxFallas < 1 SET @MaxFallas = 1;  -- mínimo 1 par de columnas

------------------------------------------------------------
-- 3) COLUMNAS DINÁMICAS (Nombre_Falla_i / Cantidad_Falla_i)
------------------------------------------------------------
DECLARE @ColumnasDinamicas nvarchar(max) = N'';
DECLARE @i int = 1;

WHILE @i <= @MaxFallas
BEGIN
    SET @ColumnasDinamicas += N',
    MAX(CASE WHEN b.rn = ' + CAST(@i AS varchar(10)) + N' THEN b.nombre_falla   END) AS [Nombre_Falla_' + CAST(@i AS varchar(10)) + N'],
    MAX(CASE WHEN b.rn = ' + CAST(@i AS varchar(10)) + N' THEN b.cantidad_falla END) AS [Cantidad_Falla_' + CAST(@i AS varchar(10)) + N']';
    SET @i += 1;
END

------------------------------------------------------------
-- 4) QUERY FINAL DINÁMICA (LEFT JOIN al DET para incluir 0 fallas)
------------------------------------------------------------
DECLARE @LSQ nvarchar(300) = QUOTENAME(@LinkedName);

DECLARE @SQL nvarchar(max) =
N'
WITH Base AS (
    SELECT
        p.partecod,
        LTRIM(RTRIM(s.tracod)) AS tracod_clean,
        TRY_CONVERT(bigint, LTRIM(RTRIM(s.tracod))) AS tracod_big,

        p.lotcod,
        s.turnum,
        p.fecins AS fec_envio,

        d.detcod,
        CASE WHEN d.detcod IS NULL THEN NULL
             ELSE COALESCE(f.desfal, ''(SIN NOMBRE FALLA)'')
        END AS nombre_falla,
        d.cantidad AS cantidad_falla,

        ROW_NUMBER() OVER (
            PARTITION BY p.partecod
            ORDER BY COALESCE(d.fecult, d.fecins), d.detcod
        ) AS rn
    FROM dbo.RCN_REM_SESION s
    INNER JOIN dbo.RCN_REM_SESION_ROL sr
        ON sr.sescod = s.sescod
       AND sr.srolstd = 1
    INNER JOIN dbo.RCN_REM_PARTE p
        ON p.srolcod = sr.srolcod
       AND p.parstd = 1

    -- ✅ CLAVE: LEFT JOIN para que el PARTE salga aunque no haya fallas
    LEFT JOIN dbo.RCN_REM_PARTE_DET d
        ON d.partecod = p.partecod
       AND d.detstd = 1

    LEFT JOIN dbo.RCN_REM_FALLA f
        ON f.codfal = d.codfal
    WHERE
        s.sesstd = 1
        AND (@Rol IS NULL OR sr.rolcod = @Rol)
        AND (@Turno IS NULL OR s.turnum = @Turno)
        AND (
            @TrabajadorCod IS NULL
            OR LTRIM(RTRIM(s.tracod)) = LTRIM(RTRIM(@TrabajadorCod))
            OR (@TrabajadorBig IS NOT NULL AND TRY_CONVERT(bigint, LTRIM(RTRIM(s.tracod))) = @TrabajadorBig)
        )
        AND (@Lote IS NULL OR p.lotcod = @Lote)
        AND (@FecDesdeDT IS NULL OR p.fecins >= @FecDesdeDT)
        AND (@FecHastaEx IS NULL OR p.fecins <  @FecHastaEx)
),
Trab AS (
    SELECT
        LTRIM(RTRIM(tracod)) AS codigo_clean,
        TRY_CONVERT(bigint, LTRIM(RTRIM(tracod))) AS codigo_big,
        trapat,
        tranom
    FROM ' + @LSQ + N'.[APPSHEET001].dbo.VIEW_FISA_RRHH_TRABAJADOR
)
SELECT
    b.tracod_clean AS [Código Trabajador],

    -- ✅ CORRECCIÓN: NULLIF(..., '''') con 4 comillas para representar '' dentro del SQL dinámico
    COALESCE(
        NULLIF(LTRIM(RTRIM(CONCAT(t.trapat, '' '', t.tranom))), ''''),
        ''NOT FOUND''
    ) AS [Trabajador],

    b.lotcod AS [N° Lote],
    b.turnum AS [Turno],
    CONVERT(varchar(10), b.fec_envio, 103) AS [Fecha Registro],
    CONVERT(varchar(8),  b.fec_envio, 108) AS [Hora Registro]
    ' + @ColumnasDinamicas + N'
FROM Base b
LEFT JOIN Trab t
    ON  (b.tracod_big IS NOT NULL AND t.codigo_big IS NOT NULL AND b.tracod_big = t.codigo_big)
     OR (b.tracod_clean = t.codigo_clean)
GROUP BY
    b.tracod_clean,
    t.trapat, t.tranom,
    b.lotcod, b.turnum, b.fec_envio
ORDER BY b.fec_envio DESC;
';

EXEC sp_executesql
    @SQL,
    N'@Rol char(2), @Turno int, @TrabajadorCod varchar(30), @TrabajadorBig bigint,
      @Lote varchar(50), @FecDesdeDT datetime, @FecHastaEx datetime',
    @Rol = @Rol,
    @Turno = @Turno,
    @TrabajadorCod = @TrabajadorCod,
    @TrabajadorBig = @TrabajadorBig,
    @Lote = @Lote,
    @FecDesdeDT = @FecDesdeDT,
    @FecHastaEx = @FecHastaEx;
