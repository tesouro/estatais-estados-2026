const container_mapa = document.querySelector(".container-mapa");
//const mapa_el = document.querySelector(".mapa");
//const mapa = d3.select(".mapa");

let mapa;
let grafico_barras, grafico_qde_lucro_prej, grafico_lucro_prej_setor, 
grafico_cor_genero, grafico_genero_lideranca, grafico_sh_lucro_preju;
let dados;

fetch("dados.json").then(response => response.json()).then(data => {

    dados = data.dados;

    d3.select(".qde-total-empresas").text(dados.length);

    const sumario_coropletico = data.coropletico;

    lucro_preju = data.lucro_preju;

    const geojson = {
        type: "FeatureCollection",
        features: data.mapa.map(({ geometry, ...properties }) => ({
            type: "Feature",
            geometry,
            properties
        }))
    };

    mapa = new Mapa(".mapa", geojson, sumario_coropletico);
    grafico_barras = new GraficoBarras("grafico-barras", dados, data.categorias);

    grafico_qde_lucro_prej = new GraficoQdeLucroPrejuizo("grafico-conta-lucro-preju", lucro_preju, grafico_barras.ufs);

    grafico_lucro_prej_setor = new GraficoLucroPrejuizoSetor("grafico-lucro-preju-setor", data.lucro_preju_setor);

    grafico_cor_genero = new GraficoQdeGeneroCor("grafico-raca-genero", data.diversidade_totais, grafico_barras.ufs);

    grafico_genero_lideranca = new GraficoLiderancaGenero("grafico-lideranca-genero", data.diversidade_lideranca, grafico_barras.ufs);

    grafico_sh_lucro_preju = new GraficoSerieHistorica("lucro-preju-sh", data.dados_historicos, "lucro_preju");
    grafico_sh_pl = new GraficoSerieHistorica("pl-sh", data.dados_historicos, "pl");

    controle_aba.dataset.abaVisivel = "mapa";

})

class Mapa {

    polygons;
    cor;

    constructor(ref, data, sumario_coropletico) {

        this.data = data;
        this.sumario_coropletico = sumario_coropletico;
        this.svg = d3.select(ref);
        this.tooltip = d3.select(".tooltip-mapa");

        const res = 2;

        this.w = res*this.svg.style("width").slice(0,-2);
        this.h = res*this.svg.style("height").slice(0,-2);

        const svgRect = this.svg.node().getBoundingClientRect();
        this.x0 = svgRect.left + window.scrollX;
        this.y0 = svgRect.top + window.scrollY;

        this.svg.attr("viewBox", `0 0 ${this.w} ${this.h}`);
        this.svg.attr("width", this.w);
        this.svg.attr("height", this.h);

        this.proj = d3.geoMercator()
                //.center([-55, -15])
                //.scale(800)
                //.translate([this.w / 2, this.h / 2])
                .fitSize([this.w, this.h], this.data)
            ;

        this.seletor_setor = document.querySelector("select[name='seletor-setor-mapa']");
        this.popula_seletor_setor();
        this.monitora_seletor_setor();

        this.draw_map();
        this.add_click_interaction();

        this.variavel_coropletico = "qde";
        this.seletor_coropletico = document.querySelector("[name='variavel-coropletico']");

        this.monitora_seletor();
        this.monitora_tooltip();
        this.atualiza_cor();

    }

    popula_seletor_setor() {

        const setores = this.sumario_coropletico
            .map(d => d.Setor)
            .filter((d, i, a) => a.indexOf(d) == i)
            .sort()
        ;

        setores.forEach(setor => {

            if (setor == "TODOS OS SETORES") return;

            const new_option = document.createElement("option");
            
            new_option.value = setor;
            new_option.textContent = setor;

            this.seletor_setor.appendChild(new_option);            

        });

        this.seletor_setor.value = "TODOS OS SETORES";
        this.setor_atual = "TODOS OS SETORES";

    }

    monitora_seletor_setor() {

        this.seletor_setor.addEventListener("change", e => {

            this.setor_atual = e.target.value;

            this.atualiza_cor();

        })        

    }

    draw_map() {

        this.polygons = this.svg.selectAll("path.uf")
            .data(this.data.features)
            .join("path")
            .classed("uf", true)
            .attr("d", d3.geoPath().projection(this.proj))
        ;

    }

    add_click_interaction() {

        this.svg.selectAll("path.uf")
            .on("click", (event, d) => this.click_handler(event, d));

    }

    click_handler(event, d) {

        this.svg.selectAll("path.uf").classed("ativo", false);
        d3.select(event.target).classed("ativo", true);

        // no mobile fica estranho
        //sumario_estado.scrollIntoView({ behavior: "smooth", block: "start"});

        this.preenche_box_estado(d.properties.abbrev_state, d.properties.name_state);

    }

    preenche_box_estado(uf, nome_estado) {

        document.querySelector(".container-visao-estado").classList.add("visivel");
        const mini_data = dados.filter(d => d.UF == uf);

        document.querySelector(".box-nome-estado").textContent = nome_estado;

        const dados_box = {
            'quantidade' : mini_data.length,
            'quantidade-dep' : mini_data.filter(d => d["Dependência"] == "DEPENDENTE").length,
            'quantidade-nao-dep' : mini_data.filter(d => d["Dependência"] == "NÃO DEPENDENTE").length,
        }

        Object.keys(dados_box).forEach(chave => {

            document.querySelector(`[data-info-box-estado="${chave}"]`).textContent = dados_box[chave];

        });

        const setores = mini_data.map(d => d.Setor).filter( (d, i, a) => a.indexOf(d) == i);

        const box_setores = document.querySelector(".box-setores");
        box_setores.innerHTML = "";

        setores.forEach(setor => {

            const subtitulo = document.createElement("p");
            subtitulo.textContent = setor;
            subtitulo.classList.add("box-titulo-setor");

            const container_lista_empresas_setor = document.createElement("ul");
            container_lista_empresas_setor.classList.add("box-container-empresas-setor");

            const empresas = mini_data.filter(d => d.Setor == setor);

            empresas.forEach(empresa => {

                const el_nome_empresa = document.createElement("li");
                el_nome_empresa.classList.add("empresa-do-setor");
                el_nome_empresa.dataset.idEmpresa = empresa.CNPJ;
                el_nome_empresa.innerHTML = empresa.Sigla + " - " + empresa.Estatal;
                
                /*
                if (empresa["Dependência"] == "DEPENDENTE") {
                    marcador_empresa.classList.add("marcador-dependente");
                } else {
                    marcador_empresa.classList.add("marcador-nao-dependente");
                } */
                
                container_lista_empresas_setor.append(el_nome_empresa);

            })

            box_setores.append(subtitulo, container_lista_empresas_setor);


        })

    }

    monitora_seletor() {

        this.seletor_coropletico.addEventListener("change", e => {

            this.variavel_coropletico = e.target.value;

            this.atualiza_cor();

        })

    }

    atualiza_cor() {

        this.sumario_coropletico_setor = this.sumario_coropletico
            .filter(d => d.Setor == this.setor_atual)
        ;

        const valores = this.sumario_coropletico_setor
            .map(d => d[this.variavel_coropletico])
        ;

        const vlr_min = d3.min(valores);
        const vlr_max = d3.max(valores);

        if (this.variavel_coropletico != "lucro_prejuizo") {

            this.cor = d3.scaleQuantile().domain(valores).range(d3.schemeGnBu[5]);

        } else {

            const valores_negativos = valores.filter(d => d <= 0)
            const valores_positivos = valores.filter(d => d > 0)

            this.cor_negativos = d3.scaleQuantile()
                .domain(valores_negativos)
                .range(d3.schemeReds[3].slice().reverse());

            this.cor_positivos = d3.scaleQuantile()
                .domain(valores_positivos)
                .range(d3.schemeBlues[3]);

        }

        this.polygons.style("fill", d => {

            const uf = d.properties.abbrev_state;

            const el_array = this.sumario_coropletico_setor.filter(x => x.UF == uf)[0];

            if (!el_array) return "white";

            const valor = el_array[this.variavel_coropletico];

            let color;

            if (this.variavel_coropletico != "lucro_prejuizo") {

                color = this.cor(valor);

            } else {

                color = valor < 0 ? this.cor_negativos(valor) : this.cor_positivos(valor);
            }

            return color;

        })

        this.constroi_legenda();

    }

    constroi_legenda() {

        this.legenda = d3.select(".container-mapa div.legenda-mapa");

        this.legenda.html("");

        const conteudo_seletor = this.seletor_coropletico.selectedOptions[0].textContent;

        this.legenda.append("h3").text(conteudo_seletor);

        let valores_legenda, cores_legenda;

        if (this.variavel_coropletico != "lucro_prejuizo") {

            valores_legenda = this.cor.quantiles();
            cores_legenda = this.cor.range();

        } else {

            valores_legenda = [...this.cor_negativos.quantiles(), 0, ...this.cor_positivos.quantiles()];
            cores_legenda = [...this.cor_negativos.range(), ...this.cor_positivos.range()];

        }

        if (this.variavel_coropletico != "qde") {

            valores_legenda = valores_legenda.map(d =>
                this.variavel_coropletico == "desp_pessoal" ? 
                (100 * d).toLocaleString('pt-BR', {maximumFractionDigits: 0}) + "%" : 
                formata_para_legenda(d)
            );

        } else {

            valores_legenda = valores_legenda.map(d => Math.round(d,0))

        }

        cores_legenda.forEach( (cor,i) => {

            let texto;

            if (i == 0) {

                texto = "Menos de " + valores_legenda[i];

            } else if (i == cores_legenda.length - 1) {

                texto = "Mais de " + valores_legenda[i-1];

            } else {

                texto = `${valores_legenda[i-1]} a ${valores_legenda[i]}`
            }

            const linha = this.legenda.append("div").classed("linha-legenda", true);

            linha.append("span").classed("key", true).style("background-color", cor);

            linha.append("span").classed("legenda-texto", true).text(texto);

        })

    }

    constroi_legenda_by_Copilot() {

        //feito por IA, ficou trash, não usei. Por isso só uso essas desgraças para perguntar coisas.

        const formatador = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
        const formatarIntervalo = (limites, indice, total) => {
            const [min, max] = limites;

            if (indice === 0) return `≤ ${formatador.format(max)}`;
            if (indice === total - 1) return `≥ ${formatador.format(min)}`;
            return `${formatador.format(min)}–${formatador.format(max)}`;
        };

        const escalas = this.variavel_coropletico === "lucro_prejuizo"
            ? [this.cor_negativos, this.cor_positivos]
            : [this.cor];

        const itens = escalas.flatMap(escala => {
            const cores = escala.range();
            return cores.map((cor, indice) => ({
                cor,
                rotulo: formatarIntervalo(escala.invertExtent(cor), indice, cores.length)
            }));
        });
        itens.push({ cor: "gray", rotulo: "Sem dados" });

        const tituloSelecionado = this.seletor_coropletico.selectedOptions[0];
        const titulo = tituloSelecionado ? tituloSelecionado.textContent.trim() : this.variavel_coropletico;
        const linhaAltura = 20;
        const largura = 170;
        const altura = 34 + itens.length * linhaAltura;
        const legenda = this.svg.selectAll("g.legenda-coropletico")
            .data([null])
            .join("g")
            .attr("class", "legenda-coropletico")
            .attr("transform", "translate(12,12)")
            .attr("font-family", "sans-serif")
            .attr("font-size", 12);

        legenda.selectAll("rect.fundo")
            .data([null])
            .join("rect")
            .attr("class", "fundo")
            .attr("width", largura)
            .attr("height", altura)
            .attr("rx", 4)
            .attr("fill", "white")
            .attr("fill-opacity", 0.9)
            .attr("stroke", "#999");

        legenda.selectAll("text.titulo")
            .data([titulo])
            .join("text")
            .attr("class", "titulo")
            .attr("x", 8)
            .attr("y", 18)
            .attr("font-weight", "bold")
            .text(d => d);

        const linhas = legenda.selectAll("g.item")
            .data(itens)
            .join("g")
            .attr("class", "item")
            .attr("transform", (d, i) => `translate(8,${27 + i * linhaAltura})`);

        linhas.selectAll("rect")
            .data(d => [d])
            .join("rect")
            .attr("width", 18)
            .attr("height", 14)
            .attr("fill", d => d.cor);

        linhas.selectAll("text")
            .data(d => [d])
            .join("text")
            .attr("x", 25)
            .attr("y", 11)
            .text(d => d.rotulo);

    }

    monitora_tooltip() {

        this.polygons.on("mouseenter", (evento, d) => this.mostra_tooltip(evento, d, "on"));
        this.polygons.on("mouseleave", (evento, d) => this.mostra_tooltip(evento, d, "off"));

    }

    mostra_tooltip(evento, d, modo) {

        if (modo == "off") this.tooltip.classed("escondido", true);

        else {

            const w_tooltip = +this.tooltip.style("width").slice(0,-2);
            const h_tooltip = +this.tooltip.style("height").slice(0,-2);
            let x = evento.clientX + w_tooltip > window.innerWidth ? evento.clientX - w_tooltip : evento.clientX;
            if (x < 0 ) x = 10;
            const y = evento.clientY + h_tooltip > window.innerHeight ? evento.clientY - h_tooltip : evento.clientY;

            this.tooltip
                .classed("escondido", false)
                .style("left", x + "px")
                .style("top", y + "px")
            ;

            this.tooltip.select("[data-tooltip='nome estado']").text(d.properties.name_state);

            const uf = d.properties.abbrev_state;

            const mini_data = this.sumario_coropletico_setor.filter(d => d.UF == uf)[0];

            d3.select(".aviso-sem-dados").classed("escondido", mini_data);
            d3.select(".tabela-tooltip").classed("escondido", !mini_data);

            console.log(uf, mini_data);

            if (!mini_data) { return }

            ["lucro_prejuizo", "pl", "receita"].forEach(variable =>  {

                d3.select(`[data-tooltip='${variable}']`)
                    .classed("valor-negativo", mini_data[variable] < 0)
                    .text(
                        formata_para_legenda(mini_data[variable])
                    );
            })

            d3.select("[data-tooltip='qde']").html(`<strong>${mini_data.qde}</strong> ${(mini_data.qde > 1 ? " empresas" : " empresa")}`);
            d3.select("[data-tooltip='desp_pessoal']").text( (mini_data.desp_pessoal * 100).toFixed(1) + "%" );

        }

    }
}


class GraficoBarras {

    cor_ndep = "#718c35";
    cor_dep = "#f2ac29"

    cor_plr_sim = "#29A5F2";
    cor_plr_nao = "#9D4F9D";

    constructor(ref, dados, categorias) {

        this.dados = dados;
        this.svg = d3.select("." + ref);
        this.container = d3.select(".container-" + ref);

        this.seletor_setor_uf = document.querySelector('select[name="seletor-modo-grafico-barra-setor-uf"]');
        this.seletor_dep_plr = document.querySelector('select[name="seletor-modo-grafico-barra-dep-plr"]');

        this.modo_grafico_setor_uf = "setor";
        this.modo_grafico_dep_plr = "dep";

        this.categorias = categorias;

        this.w = +this.svg.style("width").slice(0,-2);
        this.h = +this.svg.style("height").slice(0,-2);

        this.margin = 10;

        this.svg.attr("viewBox", `0 0 ${this.w} ${this.h}`);
        this.svg.attr("width", this.w);
        this.svg.attr("height", this.h);

        this.prepara_listas_categorias();

        this.prepara_escalas();

        this.renderiza_grafico();

        this.mostra_rotulos("setor");

        this.monitora_seletores();

        this.atualiza_legenda("dep");

    }

    prepara_listas_categorias() {

        this.setores = this.dados
            .map(d => d.Setor)
            .filter( (d,i,a) => a.indexOf(d) == i)
        ;

        this.ufs = this.dados
            .map(d => d.UF)
            .filter( (d,i,a) => a.indexOf(d) == i)
            .sort( (a,b) => a.localeCompare(b, 'pt-BR')) // usei sugestão copilot aqui
        ;

    }

    prepara_escalas(){

        const max_numero_empresas_uf = d3.max(this.dados, d => d.n_uf);
        const max_numero_empresas_setor = d3.max(this.dados, d => d.n_setor);
        
        const maximo = Math.max(max_numero_empresas_setor, max_numero_empresas_uf);

        const largura_maxima_grafico = this.w - (2*this.margin); 
        this.largura_bloquinho = //Math.floor(
            largura_maxima_grafico / maximo;//);

        this.x = d3.scaleLinear().domain([0,maximo]).range([this.margin, this.w-this.margin]);
        this.y_setor = d3.scaleBand()
            .domain(this.setores)
            .rangeRound([this.margin, this.h - this.margin])
            .padding(0.5);

        this.y_uf = d3.scaleBand()
            .domain(this.ufs)
            .rangeRound([this.margin, this.h - this.margin])
            .padding(0.5);
        ;

        this.altura_barra = Math.floor(this.y_uf.bandwidth());

        this.cor = {
            dep : {
                "DEPENDENTE" : this.cor_dep,
                "NÃO DEPENDENTE" : this.cor_ndep
            },

            plr : {
                "SIM" : this.cor_plr_sim,
                "NÃO" : this.cor_plr_nao
            }
        }
        
        
    }

    renderiza_grafico() {

        const var_y = this.modo_grafico_setor_uf == "setor" ? "Setor" : "UF"; 
        // só porque as bixigas dos nomes dos campos estão diferentes
        // um tá setor/uf, outro Setor/UF

        const nome_var_cor = this.modo_grafico_dep_plr == "dep" ? "Dependência" : "Foi Distribuído PLR ou RVA no exercício";

        this.chart = this.svg.selectAll("rect.empresas")
            .data(this.dados)
            .join("rect")
            .classed("empresas", true)
            //.attr("data-tipo-dep", d => d["Dependência"])
            .attr("fill", d => this.cor[this.modo_grafico_dep_plr][d[nome_var_cor]])
            .attr("stroke", d => this.cor[this.modo_grafico_dep_plr][d[nome_var_cor]])
            .attr("width", this.largura_bloquinho)
            .attr("height", this.altura_barra)
            .attr("x", d => this.x(d[`pos_${this.modo_grafico_setor_uf}_${this.modo_grafico_dep_plr}`]))
            .attr("y", d => this.y_setor(d[var_y]))
        ;

    }

    atualiza_grafico(){

        const var_y = this.modo_grafico_setor_uf == "setor" ? "Setor" : "UF"; 
        const nome_var_cor = this.modo_grafico_dep_plr == "dep" ? "Dependência" : "Foi Distribuído PLR ou RVA no exercício";

        this.chart
            .transition()
            .duration(500)
            .delay((d,i) => i * 1)
            .attr("fill", d => this.cor[this.modo_grafico_dep_plr][d[nome_var_cor]])
            .attr("stroke", d => this.cor[this.modo_grafico_dep_plr][d[nome_var_cor]])
            .transition()
            .delay((d,i) => i * 1 + 250)
            .duration(1000)
            .attr("x", d => this.x(d[`pos_${this.modo_grafico_setor_uf}_${this.modo_grafico_dep_plr}`]))
            .attr("y", d => this["y_" + this.modo_grafico_setor_uf](d[var_y]))
        ;

    }

    mostra_rotulos(modo) {

        const key = modo == "setor" ? "setores" : "ufs";
        const variavel = modo == "setor" ? "Setor" : "UF";

        const props = {
            "dep" : {
                "p1" : "DEPENDENTE",
                "p2" : "NÃO DEPENDENTE"
            },
            "plr" : {
                "p2" : "SIM",
                "p1" : "NÃO"
            }
        }

        const textos = {
            "dep" : {
                "t1" : "DEP.: ",
                "t2" : "NÃO DEP.: "
            },
            "plr" : {
                "t2" : "PAGOU PLR: ",
                "t1" : "NÃO PAGOU PLR: "
            }            
        }

        const p1 = props[this.modo_grafico_dep_plr].p1;
        const p2 = props[this.modo_grafico_dep_plr].p2;

        const t1 = textos[this.modo_grafico_dep_plr].t1;
        const t2 = textos[this.modo_grafico_dep_plr].t2;

        const color1 = this.cor[this.modo_grafico_dep_plr][p1];
        const color2 = this.cor[this.modo_grafico_dep_plr][p2];

        this.rotulos = this.container.selectAll("span.rotulo")
            .data(this.categorias[modo])
            .join("span")
            .classed("rotulo", true)
            .style("left", this.x(1) + "px")
            .style("top", d => (this["y_" + modo](d[variavel])) + "px")
            .html(d => 
                d[variavel] + ": " + d["n_" + modo] + 
                " (<span style='color:" + color1 + "'>" + t1 + d[p1] + "</span>, <span style='color: " + color2 + "'>" + t2 + d[p2] + "</span>)"
            )
            .style("opacity", 0)
            .transition()
            .duration(1000)
            .delay( (d,i) => i * 50 + 1000)
            .style("opacity", 1)
        ;
    }

    monitora_seletores() {

        this.seletor_setor_uf.addEventListener("change", e => {

            const modo = e.target.value;
            this.modo_grafico_setor_uf = modo;

            grafico_barras.atualiza_grafico();
            grafico_barras.mostra_rotulos(modo);

        });

        this.seletor_dep_plr.addEventListener("change", e => {

            this.modo_grafico_dep_plr = e.target.value;

            grafico_barras.atualiza_grafico();
            grafico_barras.mostra_rotulos(this.modo_grafico_setor_uf);

            this.atualiza_legenda(this.modo_grafico_dep_plr);

        });        

    }

    atualiza_legenda(modo) {

        if (modo == "dep") {

            this.key1 = "Dependentes";
            this.key2 = "Não dependentes";

            this.color1 = this.cor_dep;
            this.color2 = this.cor_ndep;          

        } 

        if (modo == "plr") {

            this.key2 = "Pagaram PLR";
            this.key1 = "Não pagaram PLR";

            this.color2 = this.cor_plr_sim;
            this.color1 = this.cor_plr_nao;    

        }

        const legendas = d3.select(".legenda-grafico-barras");

        legendas.select(".key-1").style("background-color", this.color1);
        legendas.select(".legenda-1").text(this.key1);

        legendas.select(".key-2").style("background-color", this.color2);
        legendas.select(".legenda-2").text(this.key2);        

    }

}

class GraficoQdeLucroPrejuizo {

    constructor(ref, dados, ufs) {

        this.dados = dados;
        this.setores = this.dados.map(d => d.Setor).filter( (d,i,a) => a.indexOf(d) == i);
        this.ufs = ufs;

        this.setor_atual = "Todos";
        this.uf_atual = "Todas";

        this.svg = d3.select("." + ref);
        this.container = d3.select(".container-" + ref);
        this.wrapper = document.querySelector(".container-" + ref).parentElement;
    

        this.aviso_clique = d3.select(".aviso-clique-qde-empresas");
        this.aviso_sem_dados = d3.select(".aviso-sem-dados-qde-empresas");

        this.container_tabela_empresas = this.container.select(".wrapper-table-empresas-lucro-prejuizo");
        this.tabela_empresas = document.querySelector(".wrapper-table-empresas-lucro-prejuizo table");
        this.button_fechar_tabela = this.container_tabela_empresas.node().querySelector("button.fechar-tabela-empresas");

        this.seletor_setor = document.querySelector('[name="seletor-setor-lucro-preju"]');
        this.seletor_uf = document.querySelector('[name="seletor-uf-lucro-preju"]');

        this.w = +this.svg.style("width").slice(0,-2);
        this.h = +this.svg.style("height").slice(0,-2);

        this.margin = 15;

        this.svg.attr("viewBox", `0 0 ${this.w} ${this.h}`);
        this.svg.attr("width", this.w);
        this.svg.attr("height", this.h);  
        
        this.monta_componentes_grafico();
        this.monta_eixos();
        this.atualiza_grafico();

        this.popula_seletores();
        this.monitora_seletores();
        this.monitora_botao_fechar_tabela();

    }

    monta_componentes_grafico() {

        this.x = d3.scaleBand()
            .domain(["DEPENDENTE", "NÃO DEPENDENTE", "TOTAL"])
            .range([
                this.margin * 2,
                this.w - this.margin
            ])
        ;

        this.y = d3.scaleLinear()
            .domain([0, 1])
            .range([this.margin, this.h - this.margin * 3])
        ;

        this.h_ = d3.scaleLinear()
            .domain([0, 1])
            .range([0, this.h - 4 * this.margin])
        ;

    }

    monta_eixos() {

        const data_y = [0, 0.25, 0.5, 0.75, 1];
        const data_x = ["DEPENDENTE", "NÃO DEPENDENTE", "TOTAL"];


        // y

        this.svg.append("g").classed("legendas", true)
            .selectAll("line.legenda-y")
            .data(data_y)
            .join("line")
            .classed("leganda-y", true)
            .attr("x1", this.x("DEPENDENTE") + this.x.bandwidth() * 0.5 - 20)
            .attr("x2", this.x("DEPENDENTE") + this.x.bandwidth() * 0.5 - 10)
            .attr("y1", d => this.y(d))
            .attr("y2", d => this.y(d))
            .attr("stroke", "black")    
        ;

        this.container.selectAll("p.texto-legendas-y")
            .data(data_y)
            .join("p")
            .classed("texto-legendas-y", true)
            .style("left", (this.x("DEPENDENTE") + this.x.bandwidth() * 0.5 - 20) + "px")
            .style("top", d => this.y(d) + "px")
            .text(d => (1 - d) * 100 + "%")
        ;

        // x

        this.svg.append("g").classed("legendas", true)
            .selectAll("line.legenda-x")
            .data(data_x)
            .join("line")
            .classed("leganda-x", true)
            .attr("x1", d => this.x(d) + this.x.bandwidth() * 0.75)
            .attr("x2", d => this.x(d) + this.x.bandwidth() * 0.75)
            .attr("y1", d => this.y(1) + 10)
            .attr("y2", d => this.y(1) + 20)
            .attr("stroke", "black")    
        ;        

        this.container.selectAll("p.texto-legendas-x")
            .data(data_x)
            .join("p")
            .classed("texto-legendas-x", true)
            .style("left", d => (this.x(d) + this.x.bandwidth() * 0.75) + "px")
            .style("top", d => this.y(1) + 20 + "px")
            .text(d => d)
        ;


    }

    atualiza_grafico() {

        const mini_data = this.dados.filter(d => d.UF == this.uf_atual && d["Setor"] == this.setor_atual);

        console.log(mini_data);

        if (mini_data.length == 0) {

            this.svg.transition().duration(500).style("opacity", 0);
            this.aviso_sem_dados.classed("escondido", false);
            this.aviso_clique.classed("escondido", true);
            this.container.selectAll(".texto-legendas-y").transition().duration(500).style("opacity", 0)
            this.container.selectAll(".rotulo-grafico").classed("escondido", true);
            return;

        } else {

            this.svg.transition().duration(500).style("opacity", 1);
            this.aviso_sem_dados.classed("escondido", true);
            this.aviso_clique.classed("escondido", false);
            this.container.selectAll(".texto-legendas-y").transition().duration(500).style("opacity", 1);
        }

        this.rects = this.svg.selectAll("rect.lucro-preju").data(mini_data).join("rect")
            .attr("class", d => d.tipo)
            .classed("lucro-preju", true)
            .attr("x", d => this.x(d["Dependencia"]) + this.x.bandwidth() * 0.5)
            .attr("width", this.x.bandwidth() * 0.5)
        ;

        this.rects
            .transition()
            .duration(500)
            .attr("y", d => this.y(d.h0))
            .attr("height", d => this.h_(d.pct))            
        ;

        this.rects.on("click", (e,d) => this.mostra_tabela(e,d));

        this.adiciona_rotulos(mini_data);

    }

    adiciona_rotulos(mini_data) {

        this.container.selectAll("span.rotulo-grafico")
            .data(mini_data)
            .join("span")
            .classed("rotulo-grafico", true)
            .classed("escondido", d => d.qde == 0)
            .style("left", 
                d => (this.x(d["Dependencia"]) + this.x.bandwidth() * 0.5) + "px"
            )
            .style("width", (this.x.bandwidth() * 0.5) + "px" )
            .html(d => `${d.qde}<br> (${(d.pct * 100).toFixed(1)}%)`)
            .transition()
            .duration(500)
            .style("top", d => this.y(d.h0) + "px")
        ;

    }

    mostra_tabela(e,d) {

        e.stopPropagation(); // cortesia do Copilot, isso eu não me liguei.

        this.aviso_clique.classed("invisivel", true);

        this.container_tabela_empresas.classed("escondido", false);

        this.container_tabela_empresas.select("span.table-empresas-indica-lucro-preju").text(d.tipo == "preju" ? "prejuízo" : d.tipo).classed("lucro", d.tipo == "lucro");

        let texto_dep; 
        
        if (d.Dependencia == "TOTAL") texto_dep = ""
            else if (d.Dependencia == "NÃO DEPENDENTE") texto_dep = " do tipo NÃO DEPENDENTE"
            else texto_dep = " do tipo DEPENDENTE"
        ;

        this.container_tabela_empresas.select("span.table-empresas-lucro-preju-dep-ou-ndep").text(texto_dep);

        // mini dados

        let i = 0;

        const mini_data = dados.filter(dado => {
    
            const lucro_preju_valor = Number(dado["Lucro / Prejuízo Líquido do Exercício"].replace(",", "."));
            const lucro_preju = lucro_preju_valor >= 0 ? "lucro" : "preju";

/*             console.log(d.tipo, lucro_preju, d.tipo == lucro_preju, "\n", 
                d.Dependencia, dado["Dependência"],  d.Dependencia == "TOTAL" ? true : dado["Dependência"] == d.Dependencia, "\n",
                d.UF, dado.UF, d.UF == "Todas" ? true : dado.UF == d.UF, "\n",
                d.Setor, dado.Setor, d.Setor == "Todos" ? true : dado.Setor == d.Setor, "\n"
            ); */

            const corresponde = d.tipo == lucro_preju
                && (d.Dependencia == "TOTAL" || dado["Dependência"] == d.Dependencia)
                && (d.UF == "Todas" || dado.UF == d.UF)
                && (d.Setor == "Todos" || dado.Setor == d.Setor);

            if (corresponde) i++;

            return corresponde;
        });

        const tbody = this.tabela_empresas.querySelector("tbody");
        tbody.innerHTML = "";

        mini_data.forEach(row => {

            const new_table_row = document.createElement("tr")
            const new_th = document.createElement("th");
            new_th.scope = "row";
            new_th.textContent = row.Estatal;

            const new_td_dep = document.createElement("td");
            new_td_dep.textContent = row["Dependência"];

            const new_td_lucro = document.createElement("td");
            const lucro = Number(row["Lucro / Prejuízo Líquido do Exercício"].replace(",", "."));
            new_td_lucro.textContent = formata_valor_brasileiro(lucro);
            if (lucro >= 0) new_td_lucro.classList.add("lucro");
            new_td_lucro.classList.add("valor");

            new_table_row.appendChild(new_th);
            new_table_row.appendChild(new_td_dep);
            new_table_row.appendChild(new_td_lucro);

            tbody.appendChild(new_table_row);


        })



        this.monitora_wrapper(true);

    }

    esconde_tabela() {

        this.aviso_clique.classed("invisivel", false);
        this.container_tabela_empresas.classed("escondido", true);
        this.monitora_wrapper(false);

    }

    popula_seletores() {

        this.setores.forEach(setor => {

            if (setor === "Todos") return;

            const new_option = document.createElement("option");
            
            new_option.value = setor;
            new_option.textContent = setor;

            this.seletor_setor.appendChild(new_option);

        });

        this.ufs.forEach(uf => {

            if (uf == "Todas") return;

            const new_option = document.createElement("option");
            
            new_option.value = uf;
            new_option.textContent = uf;

            this.seletor_uf.appendChild(new_option);

        });        

    }

    monitora_seletores() {

        this.seletor_setor.addEventListener("change", e => {

            this.setor_atual = e.target.value;
            this.atualiza_grafico();

        })

        this.seletor_uf.addEventListener("change", e => {

            this.uf_atual = e.target.value;
            this.atualiza_grafico();

        })

    }

    monitora_wrapper(on) {

        console.log("monitorando", on);

        this.wrapperClickHandler ??= e => {
            const tabela = this.container_tabela_empresas.node();
            if (tabela && tabela.contains(e.target)) return;
            this.esconde_tabela(e);
        };

        if (on) this.wrapper.addEventListener("click", this.wrapperClickHandler);
        else this.wrapper.removeEventListener("click", this.wrapperClickHandler);
    }

    monitora_botao_fechar_tabela() {

        this.button_fechar_tabela.addEventListener("click", e => {

            e.stopPropagation();
            this.esconde_tabela();

        });

    }
}

class GraficoLucroPrejuizoSetor {

    constructor(ref, dados) {

        this.dados = dados;

        this.svg = d3.select("." + ref);
        this.container = d3.select(".container-" + ref);

        this.w = +this.svg.style("width").slice(0,-2);
        this.h = +this.svg.style("height").slice(0,-2);

        this.margin_w = 45;
        this.margin_h = 10;

        this.svg.attr("viewBox", `0 0 ${this.w} ${this.h}`);
        this.svg.attr("width", this.w);
        this.svg.attr("height", this.h);  

        this.monta_escalas();
        this.desenha();

    }    

    monta_escalas() {

        const limites_valores = d3.extent(this.dados, d => d.lucro_preju);

        this.x = d3.scaleLinear()
            .domain(
                limites_valores                
            )
            .range(
                [this.margin_w, this.w - this.margin_w]
            )
        ;

        const max_valor_abs = d3.max([limites_valores[1], Math.abs(limites_valores[0])]);

        const w_max = this.x(max_valor_abs) - this.x(0);

        this.w = d3.scaleLinear()
            .domain(
                [0, max_valor_abs]
            )
            .range(
                [0, w_max]
            )
        ;
                

        this.y = d3.scaleBand()
            .domain(
                this.dados.map(d => d.Setor)
            )
            .range(
                [this.margin_h, this.h - this.margin_h]
            )
            .padding(1)
        ;

        this.altura_barra = Math.floor(this.y.bandwidth());
    }

    desenha() {

        const height = 15;

        this.chart = this.svg.selectAll("rect.barras-lucro-preju-setor")
            .data(this.dados)
            .join("rect")
            .classed("barras-lucro-preju-setor", true)
            .classed("preju", d => d.lucro_preju < 0)
            .classed("lucro", d => d.lucro_preju > 0)
            .attr("x", this.x(0))
            .attr("y", d => this.y(d.Setor))
            .attr("width", d => this.w(Math.abs(d.lucro_preju)))
            .attr("height", height)
            .attr("transform", d => `translate(${d.lucro_preju > 0 ? 0 : -this.w(Math.abs(d.lucro_preju))})`)
        ;

        // rotulos
        this.container.selectAll("span.rotulo")
            .data(this.dados)
            .join("span")
            .classed("rotulo", true)
            .classed("preju", d => d.lucro_preju < 0)
            .classed("lucro", d => d.lucro_preju > 0)
            .style("left", d => (this.x(0) + this.w(d.lucro_preju)) + "px" )
            .style("top", d => this.y(d.Setor) + "px")
            .text(d => formata_para_legenda(d.lucro_preju))
        ;        
        
        // legenda
        this.container.selectAll("span.rotulos-eixo")
            .data(this.dados)
            .join("span")
            .classed("rotulo-eixo", true)
            .classed("preju", d => d.lucro_preju < 0)
            .classed("lucro", d => d.lucro_preju > 0)
            .style("left", d => this.x(0) + "px" )
            .style("top", d => this.y(d.Setor) + "px")
            .style("line-height", height + "px")
            .text(d => d.Setor)
        ;    


    }


}

class GraficoSerieHistorica {

    constructor(ref, dados, variavel) {

        this.dados = dados;
        this.setores = this.dados.map(d => d.Setor).filter( (d,i,a) => a.indexOf(d) == i);
        this.anos = this.dados.map(d => d.ano).filter( (d,i,a) => a.indexOf(d) == i);
        this.ufs = this.dados.map(d => d.UF).filter( (d,i,a) => a.indexOf(d) == i);

        this.variavel_atual = variavel;

        this.setor_atual = "Todos";
        this.uf_atual = "Todas";

        this.svg = d3.select(".grafico-" + ref);
        this.container = d3.select(".container-grafico-" + ref);

        this.seletor_setor = document.querySelector(`[name="seletor-setor-${ref}"]`);
        this.seletor_uf = document.querySelector(`[name="seletor-uf-${ref}"]`);

        this.rotulo_unidade = this.container.select(".rotulo-unidade");
        this.tooltip = this.container.select(".rotulo-tooltip");

        this.w = +this.svg.style("width").slice(0,-2);
        this.h = +this.svg.style("height").slice(0,-2);

        this.margin = 15;

        this.svg.attr("viewBox", `0 0 ${this.w} ${this.h}`);
        this.svg.attr("width", this.w);
        this.svg.attr("height", this.h);  
        
        this.monta_componentes_grafico();
        this.monta_eixos();
        this.atualiza_grafico();

        this.popula_seletores();
        this.monitora_seletores();

    }

    monta_componentes_grafico() {

        this.x = d3.scaleBand()
            .domain(this.anos)
            .range([
                this.margin * 2,
                this.w - this.margin
            ])
        ;

        this.y = d3.scaleLinear()
            .domain(d3.extent(this.dados, d => d[this.variavel_atual]))
            .range([this.h - this.margin * 3, this.margin])
        ;

        this.line = d3.line(
            (d) => this.x(d.ano) + this.x.bandwidth() * 0.5, 
            (d) => this.y(d[this.variavel_atual])
        ).curve(d3.curveCatmullRom.alpha(0.5))
        ;

        this.path = this.svg.append("path").classed("grafico-linha", true);

    }

    monta_eixos() {

        this.gx = this.svg.append("g")
            .classed("eixos", true)
            .classed("eixo-x", true)
            .attr("transform", `translate(0,${this.y.range()[0]})`)
            .call(d3.axisBottom(this.x));

        this.gy = this.svg.append("g")
            .classed("eixos", true)
            .attr("transform", `translate(${this.x.range()[0]},0)`)
            .call(
                d3.axisLeft(this.y)
                    .tickFormat(
                        d => `${(d / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}`))
        ;

        this.eixo_horizontal = this.svg.append("line")
            .classed("eixo-horizontal", true)
            .attr("x1", this.x.range()[0])
            .attr("x2", this.x.range()[1])
            .attr("y1", this.y(0))
            .attr("y2", this.y(0))
        ;

        this.rotulo_unidade
            .style("top", this.y.range()[1] + "px")
            .style("left", this.x.range()[0] + "px")
        ;



    }

    atualiza_grafico() {

        const mini_data = this.dados.filter(d => d.UF == this.uf_atual && d["Setor"] == this.setor_atual);

        if (mini_data.length == 0) {

            this.svg.transition().duration(500).style("opacity", 0);
            this.rotulo_unidade.html("Sem dados para essa combinação de setor e estado.");
            this.rotulo_unidade.classed("disclaimer", true);
            return;

        } else {

            this.svg.transition().duration(500).style("opacity", 1);
            this.rotulo_unidade.classed("disclaimer", false);

        }

        const extent = d3.extent(mini_data, d => d[this.variavel_atual]);

        const unidades = [
            { valor: 1e12, sufixo: "tri" },
            { valor: 1e9,  sufixo: "bi" },
            { valor: 1e6,  sufixo: "mi" },
            { valor: 1e3,  sufixo: "mil" }
        ];

        const min_abs = Math.abs(extent[0]);
        const unidade = unidades.find(u => min_abs >= u.valor);

        if ( extent[0] > 0 && extent[1] > 0 ) extent[0] = 0; // para sempre ter o zero no gráfico
        if ( extent[0] < 0 && extent[1] < 0 ) extent[1] = 0; // para sempre ter o zero no gráfico

        // casos em que os valores estão todos zerado (PB)
        if (extent[0] == 0 & extent[1] == 0) {
            extent[0] = -1e3;
            extent[1] =  1e3;
        }

        this.y.domain(extent);

        this.path
            .transition()
            .duration(500)
            .attr("d", this.line(mini_data))  
            .attr("fill", "none")
            .attr("stroke", "black")
            .attr("stroke-width", "2px")       
        ;

        this.circulos = this.svg.selectAll("circle.pontos-sh").data(mini_data).join("circle")
            .classed("pontos-sh", true)
            .classed("lucro", d => d[this.variavel_atual] > 0)
        ;

        this.circulos
            .transition()
            .duration(500)
            .delay( (d,i) => i * 50)
            .attr("cx", d => this.x(d.ano) + this.x.bandwidth() * 0.5)
            .attr("cy", d => this.y(d[this.variavel_atual]))
            .attr("r", 6)
        ;

        this.circulos
            .on("mouseenter", (e, d) => this.mostra_tooltip(e, d))
        ;
        this.circulos
            .on("mouseleave", (e, d) => this.esconde_tooltip(e, d))
        ;        

        this.eixo_horizontal
            .transition()
            .duration(500) // por no css?
            .attr("y1", this.y(0))
            .attr("y2", this.y(0))
        ;

        this.gy
            .transition()
            .duration(500)
            .call(
                d3.axisLeft(this.y)
                .tickFormat(
                    d => `${(d / unidade.valor).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}`)
            )
        ;     
        
        this.rotulo_unidade.html("R$ "+  unidade.sufixo);

        //this.adiciona_rotulos(mini_data);

    }

    adiciona_rotulos(mini_data) {

        this.container.selectAll("span.rotulo-grafico")
            .data(mini_data)
            .join("span")
            .classed("rotulo-grafico", true)
            .classed("escondido", d => d.qde == 0)
            .style("left", 
                d => (this.x(d["Dependencia"]) + this.x.bandwidth() * 0.5) + "px"
            )
            .style("width", (this.x.bandwidth() * 0.5) + "px" )
            .html(d => `${d.qde}<br> (${(d.pct * 100).toFixed(1)}%)`)
            .transition()
            .duration(500)
            .style("top", d => this.y(d.h0) + "px")
        ;

    }

    mostra_tooltip(e, d) {

        this.tooltip.classed("invisivel", false);
        this.tooltip.select(".rotulo-tooltip-ano").text(d.ano);
        this.tooltip.select(".rotulo-tooltip-valor").text(formata_para_legenda(d[this.variavel_atual])).classed("lucro", d[this.variavel_atual] > 0);

        const w_tooltip = +this.tooltip.style("width").slice(0,-2);

        this.tooltip
            .style("left", ( (this.x(d.ano) + this.x.bandwidth() * 0.5 + 6 + w_tooltip) > this.w ? (this.x(d.ano) + this.x.bandwidth() * 0.5 + 6 - w_tooltip) : (this.x(d.ano) + this.x.bandwidth() * 0.5 + 6) ) + "px")
            .style("top", (this.y(d[this.variavel_atual]) - 6) + "px")
        ;

    }

    esconde_tooltip() {
        this.tooltip.classed("invisivel", true);
    }

    popula_seletores() {

        this.setores.forEach(setor => {

            if (setor === "Todos") return;

            const new_option = document.createElement("option");
            
            new_option.value = setor;
            new_option.textContent = setor;

            this.seletor_setor.appendChild(new_option);

        });

        this.ufs.forEach(uf => {

            if (uf == "Todas") return;

            const new_option = document.createElement("option");
            
            new_option.value = uf;
            new_option.textContent = uf;

            this.seletor_uf.appendChild(new_option);

        });    
        
        this.seletor_setor.value = "Todos";
        this.seletor_uf.value = "Todas";

    }

    monitora_seletores() {

        this.seletor_setor.addEventListener("change", e => {

            this.setor_atual = e.target.value;
            this.atualiza_grafico();

        })

        this.seletor_uf.addEventListener("change", e => {

            this.uf_atual = e.target.value;
            this.atualiza_grafico();

        })

    }

}

class GraficoQdeGeneroCor {

    constructor(ref, dados, ufs) {

        this.dados = dados;
        this.setores = this.dados.map(d => d.Setor).filter( (d,i,a) => a.indexOf(d) == i);
        this.ufs = ufs;

        this.setor_atual = "Todos";
        this.uf_atual = "Todas";

        this.svg = d3.select("." + ref);
        this.container = d3.select(".container-" + ref);

        this.disclaimer_sem_dados = this.container.select(".disclaimer-sem-dados");

        this.seletor_setor = document.querySelector('[name="seletor-setor-racagenero"]');
        this.seletor_uf = document.querySelector('[name="seletor-uf-racagenero"]');

        this.w = +this.svg.style("width").slice(0,-2);
        this.h = +this.svg.style("height").slice(0,-2);

        this.margin = 20;

        this.svg.attr("viewBox", `0 0 ${this.w} ${this.h}`);
        this.svg.attr("width", this.w);
        this.svg.attr("height", this.h);  
        
        this.monta_componentes_grafico();
        this.monta_eixos();
        this.atualiza_grafico();

        this.popula_seletores();
        this.monitora_seletores();

    }

    monta_componentes_grafico() {

        const cores = this.dados.map( d => d.cor).filter(
            (d, i, a) => a.indexOf(d) == i
        )

        this.cores = cores;

        const max_pos = d3.max(this.dados, d => d.pos);
        const max_contagem = d3.max(this.dados, d => d.contagem);
        const max_pct = d3.max(this.dados, d => (d.pos + d.contagem) / d.total);

        this.x = d3.scaleBand()
            .domain(cores)
            .range([
                this.margin * 2,
                this.w - this.margin
            ])
        ;

        this.h_ = d3.scaleLinear()
            .domain([0, max_pct])//max_pos + max_contagem])
            .range([0, this.h - this.margin * 3])
        ;

        this.y = d3.scaleLinear()
            .domain([0, max_pct])//max_pos + max_contagem])
            .range([this.h - this.margin * 2, this.margin])
        ;

    }

    monta_eixos() {

        //const data_y = [0, 0.25, 0.5, 0.75, 1];
        //const data_x = ["DEPENDENTE", "NÃO DEPENDENTE", "TOTAL"];


        // y

        /*
        this.svg.append("g").classed("legendas", true)
            .selectAll("line.legenda-y")
            .data(data_y)
            .join("line")
            .classed("leganda-y", true)
            .attr("x1", this.x("DEPENDENTE") + this.x.bandwidth() * 0.5 - 20)
            .attr("x2", this.x("DEPENDENTE") + this.x.bandwidth() * 0.5 - 10)
            .attr("y1", d => this.y(d))
            .attr("y2", d => this.y(d))
            .attr("stroke", "black")    
        ;

        this.container.selectAll("p.texto-legendas-y")
            .data(this.cores)
            .join("p")
            .classed("texto-legendas-y", true)
            .style("left", (this.x("DEPENDENTE") + this.x.bandwidth() * 0.5 - 20) + "px")
            .style("top", d => this.y(d) + "px")
            .text(d => (1 - d) * 100 + "%")
        ;

        // x

        this.svg.append("g").classed("legendas", true)
            .selectAll("line.legenda-x")
            .data(data_x)
            .join("line")
            .classed("leganda-x", true)
            .attr("x1", d => this.x(d) + this.x.bandwidth() * 0.75)
            .attr("x2", d => this.x(d) + this.x.bandwidth() * 0.75)
            .attr("y1", d => this.y(1) + 10)
            .attr("y2", d => this.y(1) + 20)
            .attr("stroke", "black")    
        ;    */    

       this.eixo_x = this.container.selectAll("p.texto-legendas-x")
            .data(this.cores)
            .join("p")
            .classed("texto-legendas-x", true)
            .style("left", d => this.x(d) + "px")
            .style("top", d => this.y(0) + "px")
            .text(d => d)
        ;


    }

    atualiza_grafico() {

        const mini_data = this.dados.filter(d => d.UF == this.uf_atual && d["Setor"] == this.setor_atual);

        if (mini_data.length == 0) {

            this.svg
                .transition()
                .duration(500)    
                .style("opacity", 0)
            ;

            this.eixo_x.style("opacity", 0);

            this.disclaimer_sem_dados.classed("escondido", false);

        } else {

            this.svg.style("opacity", 1);

            this.eixo_x.style("opacity", 1);

            this.disclaimer_sem_dados.classed("escondido", true);

        }
        //atualiza escala
        const max_pct = d3.max(mini_data, d => (d.pos + d.contagem) / d.total);

        this.y.domain([0, max_pct]);
        this.h_.domain([0, max_pct]);

        this.svg.selectAll("rect.cor-genero").data(mini_data).join("rect")
            .attr("class", d => d.genero)
            .classed("cor-genero", true)
            .attr("x", d => this.x(d.cor)) //+ this.x.bandwidth() * 0.5)
            .attr("width", this.x.bandwidth() * 0.5)
            .transition()
            .duration(500)
            .attr("y", d => d.total == 0 ? this.y.range()[0] : this.y(d.pos/d.total) - this.h_(d.contagem/d.total) )
            .attr("height", d => d.total == 0 ? 0 : this.h_(d.contagem/d.total))            
        ;

        this.adiciona_rotulos(mini_data);

    }

    adiciona_rotulos(mini_data) {

        this.container.selectAll("span.rotulo-grafico")
            .data(mini_data.filter(d => d.genero == "masculino"))
            .join("span")
            .classed("rotulo-grafico", true)
            .classed("escondido", d => d.contagem == 0)
            .style("left", d => this.x(d.cor) + "px")
            .style("width", (this.x.bandwidth() * 0.5) + "px" )
            .html(d => `${d.contagem + d.pos}`)
            .transition()
            .duration(500)
            .style("top", d => (this.y(d.pos/d.total) - this.h_(d.contagem/d.total)) + "px")
        ;

        this.container.selectAll("span.rotulo-barras-empilhadas.rotulo-grafico")
            .data(mini_data)
            .join("span")
            .attr("class", d => d.genero)
            .classed("rotulo-grafico", true)
            .classed("rotulo-barras-empilhadas", true)
            .classed("escondido", d => d.contagem == 0)
            .html(d => `${(100 * d.contagem / d.Total_agrupamento).toFixed(0)}%`)
            .style("left", d => this.x(d.cor) + "px")
            .style("width", (this.x.bandwidth() * 0.5) + "px" )
            .transition()
            .duration(500)
            .style("top", d => (this.y(d.pos/d.total) - this.h_(d.contagem/d.total)) + "px")
        ;       

    }

    popula_seletores() {

        this.setores.forEach(setor => {

            if (setor === "Todos") return;

            const new_option = document.createElement("option");
            
            new_option.value = setor;
            new_option.textContent = setor;

            this.seletor_setor.appendChild(new_option);

        });

        this.ufs.forEach(uf => {

            if (uf == "Todas") return;

            const new_option = document.createElement("option");
            
            new_option.value = uf;
            new_option.textContent = uf;

            this.seletor_uf.appendChild(new_option);

        });   
        
        this.seletor_setor.value = this.setor_atual;

    }

    monitora_seletores() {

        this.seletor_setor.addEventListener("change", e => {

            this.setor_atual = e.target.value;
            this.atualiza_grafico();

        })

        this.seletor_uf.addEventListener("change", e => {

            this.uf_atual = e.target.value;
            this.atualiza_grafico();

        })

    }

}

class GraficoLiderancaGenero {

    constructor(ref, dados, ufs) {

        this.dados = dados;
        this.setores = this.dados.map(d => d.Setor).filter( (d,i,a) => a.indexOf(d) == i);
        this.ufs = ufs;

        this.setor_atual = "Todos";
        this.uf_atual = "Todas";

        this.svg = d3.select("." + ref);
        this.container = d3.select(".container-" + ref);

        this.seletor_setor = document.querySelector('[name="seletor-setor-liderancagenero"]');
        this.seletor_uf = document.querySelector('[name="seletor-uf-liderancagenero"]');

        this.disclaimer_sem_dados = this.container.select(".disclaimer-sem-dados");

        this.w = +this.svg.style("width").slice(0,-2);
        this.h = +this.svg.style("height").slice(0,-2);

        this.margin = 20;

        this.svg.attr("viewBox", `0 0 ${this.w} ${this.h}`);
        this.svg.attr("width", this.w);
        this.svg.attr("height", this.h);  
        
        this.monta_componentes_grafico();
        this.monta_eixos();
        this.atualiza_grafico();

        this.popula_seletores();
        this.monitora_seletores();

    }

    monta_componentes_grafico() {

        this.categorias = ["geral", "coordenação / supervisão", "média liderança", "alta liderança"];

        this.y = d3.scaleBand()
            .domain(this.categorias)
            .range([
                this.margin * 4,
                this.h - this.margin
            ])
        ;

        this.w_ = d3.scaleLinear()
            .domain([0, 1])//max_pos + max_contagem])
            .range([0, this.w - this.margin * 3])
        ;

        this.x = d3.scaleLinear()
            .domain([0, 1])//max_pos + max_contagem])
            .range([this.margin, this.w - this.margin * 2])
        ;

    }

    monta_eixos() {

        //const data_y = [0, 0.25, 0.5, 0.75, 1];
        //const data_x = ["DEPENDENTE", "NÃO DEPENDENTE", "TOTAL"];


        // y

        /*
        this.svg.append("g").classed("legendas", true)
            .selectAll("line.legenda-y")
            .data(data_y)
            .join("line")
            .classed("leganda-y", true)
            .attr("x1", this.x("DEPENDENTE") + this.x.bandwidth() * 0.5 - 20)
            .attr("x2", this.x("DEPENDENTE") + this.x.bandwidth() * 0.5 - 10)
            .attr("y1", d => this.y(d))
            .attr("y2", d => this.y(d))
            .attr("stroke", "black")    
        ;

        this.container.selectAll("p.texto-legendas-y")
            .data(this.cores)
            .join("p")
            .classed("texto-legendas-y", true)
            .style("left", (this.x("DEPENDENTE") + this.x.bandwidth() * 0.5 - 20) + "px")
            .style("top", d => this.y(d) + "px")
            .text(d => (1 - d) * 100 + "%")
        ;

        // x

        this.svg.append("g").classed("legendas", true)
            .selectAll("line.legenda-x")
            .data(data_x)
            .join("line")
            .classed("leganda-x", true)
            .attr("x1", d => this.x(d) + this.x.bandwidth() * 0.75)
            .attr("x2", d => this.x(d) + this.x.bandwidth() * 0.75)
            .attr("y1", d => this.y(1) + 10)
            .attr("y2", d => this.y(1) + 20)
            .attr("stroke", "black")    
        ;    */
    

        this.rotulos_barras = this.container.selectAll("p.texto-legendas-y")
            .data(this.categorias)
            .join("p")
            .classed("texto-legendas-y", true)
            .style("left", this.x(0) + "px")
            .style("top", d => this.y(d) + "px")
            .text(d => d)
        ;

    }

    atualiza_grafico() {

        const mini_data = this.dados.filter(d => d.UF == this.uf_atual && d["Setor"] == this.setor_atual);

        if (mini_data.length == 0) {

            this.svg
                .transition()
                .duration(500)    
                .style("opacity", 0)
            ;

            this.rotulos_barras.style("opacity", 0);

            this.disclaimer_sem_dados.classed("escondido", false);

        } else {

            this.svg.style("opacity", 1);

            this.rotulos_barras.style("opacity", 1);

            this.disclaimer_sem_dados.classed("escondido", true);

        }

        this.svg.selectAll("rect.genero-lideranca").data(mini_data).join("rect")
            .attr("class", d => d.genero)
            .classed("genero-lideranca", true)
            .attr("y", d => this.y(d.categoria) )
            .attr("height", this.y.bandwidth()/2)               
            .transition()
            .duration(500)
            .attr("x", d => this.x(d.pos))
            .attr("width", d => this.w_(d.pct))                     
        ;

        this.adiciona_rotulos(mini_data);

    }

    adiciona_rotulos(mini_data) {

        this.container.selectAll("span.rotulo-grafico")
            .data(mini_data)
            .join("span")
            .classed("rotulo-grafico", true)
            .classed("escondido", d => d.pct == 0)
            .style("top", d => this.y(d.categoria) + "px")  
            .style("height", this.y.bandwidth()/2 + "px")
            .html(d => `${(d.pct * 100).toFixed(1)}%<br> (${d.label})`)                      
            .transition()
            .duration(500)
            .style("left", d => this.x(d.pos) + "px")
            .style("width", d => this.w_(d.pct) + "px")           
        ;

    }

    popula_seletores() {

        this.setores.forEach(setor => {

            if (setor === "Todos") return;

            const new_option = document.createElement("option");
            
            new_option.value = setor;
            new_option.textContent = setor;

            this.seletor_setor.appendChild(new_option);

        });

        this.ufs.forEach(uf => {

            if (uf == "Todas") return;

            const new_option = document.createElement("option");
            
            new_option.value = uf;
            new_option.textContent = uf;

            this.seletor_uf.appendChild(new_option);

        });  
        
        this.seletor_setor.value = this.setor_atual;

    }

    monitora_seletores() {

        this.seletor_setor.addEventListener("change", e => {

            this.setor_atual = e.target.value;
            this.atualiza_grafico();

        })

        this.seletor_uf.addEventListener("change", e => {

            this.uf_atual = e.target.value;
            this.atualiza_grafico();

        })

    }

}

// BOTOES

const body = document.querySelector("body");
const controle_aba = document.querySelector("[data-aba-visivel]");
const barra_controle = document.querySelector(".barra-controle");
const box_setores = document.querySelector(".box-setores");

function reseta_botoes() {

    barra_controle.querySelectorAll("button").forEach(btn => btn.classList.remove("ativo"));

}

function reseta_lista_empresas() {

    document.querySelectorAll("li.empresa-do-setor").forEach(li => {
        li.classList.remove("selected");
    })

}

const formataReal = new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
 });

function formata_valor_brasileiro(valor) {

    const valor_ = Number(String(valor).replace(",", "."));

    return formataReal.format(valor_);

}

barra_controle.addEventListener("click", e => {

    if (e.target.tagName == "BUTTON") {

        const modo = e.target.dataset.modo;
        
        reseta_botoes();

        e.target.classList.add("ativo");

        controle_aba.dataset.abaVisivel = modo;

        barra_controle.scrollIntoView({ behavior: "smooth", block: "start"});

    }

});

box_setores.addEventListener("click", e => {

    const el = e.target;

    if (el.tagName == "LI") {

        reseta_lista_empresas();
        el.classList.add("selected");
        mostra_card_empresa(el.dataset.idEmpresa);

    }

})

const modal = document.querySelector("#card-empresa");
const sombra = document.querySelector("#sombra-card-empresa");
const btn_fechar_card = document.querySelector("button.fechar-card");

function mostra_card_empresa(id) {


    body.classList.add("no-scroll");
    modal.classList.add("ativo");
    sombra.classList.add("ativo");

    const dados_empresa = dados.find(d => d.CNPJ == id);

    popula_informacoes_empresa(dados_empresa);

}

function esconde_card_empresa() {

    sombra.classList.remove("ativo");
    modal.classList.remove("ativo");  
    body.classList.remove("no-scroll");
    reseta_lista_empresas();

}

sombra.addEventListener("click", e => {

    esconde_card_empresa();

})

btn_fechar_card.addEventListener("click", e => {

    esconde_card_empresa();

})

function formatarNumero(valor, casasDecimais = 0) {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: casasDecimais,
    maximumFractionDigits: casasDecimais
  }).format(valor);
}

function popula_informacoes_empresa(dados_empresa) {

    const campos = document.querySelectorAll("[data-card-empresa]");

    campos.forEach(campo => {

        const key = campo.dataset.cardEmpresa;
        const valor_numerico = campo.classList.contains("valor-numerico");
        const valor = dados_empresa[key];

        campo.innerHTML = valor_numerico ? formata_valor_brasileiro(valor) : valor;

    })

    document.querySelector(".link-carta").href = dados_empresa["Link Carta Anual"];


}


function formata_para_legenda(valor) {
    const unidades = [
        { valor: 1e12, sufixo: "tri" },
        { valor: 1e9,  sufixo: "bi" },
        { valor: 1e6,  sufixo: "mi" },
        { valor: 1e3,  sufixo: "mil" }
    ];

    const valor_abs = Math.abs(valor);
    const unidade = unidades.find(u => valor_abs >= u.valor);

    if (!unidade) {
        return `R$ ${valor.toLocaleString("pt-BR", {
            maximumFractionDigits: 0
        })}`;
    }

    const numero = valor / unidade.valor;

    const formatado = numero.toLocaleString("pt-BR", {
        maximumSignificantDigits: 3
    });

    //const sufixo = Math.abs(numero) === 1 ? unidade.singular : unidade.plural;

    const sufixo = unidade.sufixo;

    return `R$ ${formatado} ${sufixo}`;
}