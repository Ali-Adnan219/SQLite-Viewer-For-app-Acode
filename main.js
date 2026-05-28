
(function () {
    const pluginId = 'com.alis219.sqlite.viewer';

    class SQLiteViewer {
        constructor() {
            this.SQL = null;
            this.baseUrl = '';
            this.$page = null;
            this.currentDb = null;
            this.currentPage = 0;
            this.rowsPerPage = 100;
        }

        async init(baseUrl, $page) {
            this.baseUrl = baseUrl;
            this.$page = $page;

            acode.registerFileHandler(pluginId, {
                extensions: ['sqlite', 'sqlite3', 'db'],
                handleFile: async (fileInfo) => {
                    await this.openDatabase(fileInfo);
                }
            });
        }

        async loadSQLjs() {
            if (this.SQL) return this.SQL;

            return new Promise((resolve, reject) => {

                const start = async () => {
                    try {
                        const sql = await initSqlJs({
                            locateFile: file =>
                                `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/${file}`
                        });

                        this.SQL = sql;
                        resolve(sql);

                    } catch (e) {
                        reject(e);
                    }
                };

                if (window.initSqlJs) {
                    start();
                    return;
                }

                const script = document.createElement('script');

                script.src =
                    'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/sql-wasm.js';

                script.onload = start;

                script.onerror = () => {
                    reject(new Error('Failed loading sql.js'));
                };

                document.head.appendChild(script);
            });
        }

        escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text;
            return div.innerHTML;
        }

        async openDatabase(fileInfo) {
            try {

                if (this.currentDb) {
                    this.currentDb.close();
                    this.currentDb = null;
                }

                const fsOperation = acode.require('fsOperation');

                const file = fsOperation(fileInfo.uri);

                const buffer = await file.readFile();

                const SQL = await this.loadSQLjs();

                this.currentDb = new SQL.Database(
                    new Uint8Array(buffer)
                );

                const filename =
                    fileInfo.name ||
                    fileInfo.filename ||
                    fileInfo.uri?.split('/').pop() ||
                    'SQLite Viewer';

                this.showUI(
    this.currentDb,
    fileInfo.name || fileInfo.filename || 'SQLite Viewer'
);

            } catch (err) {
                console.error(err);
                alert('SQLite Error: ' + err.message);
            }
        }

        showUI(db, title) {

            this.$page.settitle(title);

            this.$page.innerHTML = `
            <style>
                #sqlite-container{
                    padding:15px;
                    color:var(--primary-text-color);
                    overflow:auto;
                    height:100%;
                }

                .table-item{
                    background:var(--secondary-color);
                    padding:15px;
                    margin-bottom:10px;
                    border-radius:10px;
                    border:1px solid var(--border-color);
                    cursor:pointer;
                }

                .table-item:active{
                    opacity:.7;
                }

                .data-table-wrapper{
                    overflow:auto;
                    max-height:70vh;
                    border:1px solid var(--border-color);
                    border-radius:10px;
                }

                table{
                    width:100%;
                    border-collapse:collapse;
                }

                th,td{
                    border:1px solid var(--border-color);
                    padding:10px;
                    white-space:nowrap;
                }

                th{
                    position:sticky;
                    top:0;
                    background:var(--secondary-color);
                }

                .btn{
                    padding:10px 15px;
                    margin:5px;
                    border:none;
                    border-radius:8px;
                    background:var(--secondary-color);
                    color:var(--primary-text-color);
                }

                .toolbar{
                    margin-bottom:15px;
                }
            </style>

            <div id="sqlite-container">
                <div id="content"></div>
            </div>
            `;

            const content = this.$page.querySelector('#content');

            const renderTables = () => {

                const tables = db.exec(`
                    SELECT name FROM sqlite_master
                    WHERE type='table'
                    ORDER BY name;
                `);

                if (!tables.length) {
                    content.innerHTML = '<p>No tables found.</p>';
                    return;
                }

                let html = '<h3>Tables</h3>';

                tables[0].values.forEach(row => {

                    html += `
                    <div class="table-item"
                         data-table="${this.escapeHtml(row[0])}">
                        📁 ${this.escapeHtml(row[0])}
                    </div>
                    `;
                });

                content.innerHTML = html;

                content.querySelectorAll('.table-item')
                    .forEach(item => {

                    item.onclick = () => {
                        this.currentPage = 0;
                        renderData(item.dataset.table);
                    };
                });
            };

            const renderData = (tableName) => {

                const safeName =
                    tableName.replace(/"/g, '""');

                const offset =
                    this.currentPage * this.rowsPerPage;

                const result = db.exec(`
                    SELECT * FROM "${safeName}"
                    LIMIT ${this.rowsPerPage}
                    OFFSET ${offset};
                `);

                let html = `
                <div class="toolbar">
                    <button class="btn back-btn">← Back</button>
                </div>

                <h3>${this.escapeHtml(tableName)}</h3>
                `;

                if (!result.length) {

                    html += '<p>Empty table.</p>';

                } else {

                    html += `
                    <div class="data-table-wrapper">
                    <table>
                        <thead>
                            <tr>
                    `;

                    result[0].columns.forEach(col => {
                        html += `<th>${this.escapeHtml(col)}</th>`;
                    });

                    html += '</tr></thead><tbody>';

                    result[0].values.forEach(row => {

                        html += '<tr>';

                        row.forEach(val => {

                            const value =
                                val === null
                                ? '<i>NULL</i>'
                                : this.escapeHtml(String(val));

                            html += `<td>${value}</td>`;
                        });

                        html += '</tr>';
                    });

                    html += `
                        </tbody>
                    </table>
                    </div>
                    `;
                }

                html += `
                <div style="margin-top:15px;">
                    <button class="btn prev-btn">Previous</button>
                    <span>Page ${this.currentPage + 1}</span>
                    <button class="btn next-btn">Next</button>
                </div>
                `;

                content.innerHTML = html;

                content.querySelector('.back-btn').onclick =
                    renderTables;

                content.querySelector('.prev-btn').onclick =
                    () => {
                        if (this.currentPage > 0) {
                            this.currentPage--;
                            renderData(tableName);
                        }
                    };

                content.querySelector('.next-btn').onclick =
                    () => {
                        this.currentPage++;
                        renderData(tableName);
                    };
            };

            renderTables();

            this.$page.show();
        }

        destroy() {

            if (this.currentDb) {
                this.currentDb.close();
            }

            acode.unregisterFileHandler(pluginId);
        }
    }

    const instance = new SQLiteViewer();

    acode.setPluginInit(pluginId,
        (baseUrl, $page) => {
            instance.init(baseUrl, $page);
        }
    );

    acode.setPluginUnmount(pluginId,
        () => {
            instance.destroy();
        }
    );

})();
