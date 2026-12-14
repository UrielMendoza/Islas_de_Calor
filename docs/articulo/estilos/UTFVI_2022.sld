<?xml version="1.0" encoding="UTF-8"?>
<StyledLayerDescriptor xmlns="http://www.opengis.net/sld" xmlns:sld="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc" xmlns:gml="http://www.opengis.net/gml" version="1.0.0">
  <UserLayer>
    <sld:LayerFeatureConstraints><sld:FeatureTypeConstraint/></sld:LayerFeatureConstraints>
    <sld:UserStyle>
      <sld:Name>UTFVI_2022</sld:Name>
      <sld:Title>UTFVI · Sobrino e Irakulis (2020)</sld:Title>
      <sld:FeatureTypeStyle>
        <sld:Rule>
          <sld:RasterSymbolizer>
            <sld:ChannelSelection><sld:GrayChannel><sld:SourceChannelName>1</sld:SourceChannelName></sld:GrayChannel></sld:ChannelSelection>
            <sld:ColorMap type="intervals">
              <sld:ColorMapEntry color="#2b83ba" quantity="0.0" label="Sin efecto / ecológico: Óptimo" opacity="1"/>
              <sld:ColorMapEntry color="#abdda4" quantity="0.005" label="Débil / ecológico: Bueno" opacity="1"/>
              <sld:ColorMapEntry color="#fdae61" quantity="0.01" label="Moderado / ecológico: Normal" opacity="1"/>
              <sld:ColorMapEntry color="#f46d43" quantity="0.015" label="Fuerte / ecológico: Desfavorable" opacity="1"/>
              <sld:ColorMapEntry color="#d7191c" quantity="0.02" label="Muy fuerte / ecológico: Muy desfavorable" opacity="1"/>
              <sld:ColorMapEntry color="#7f0000" quantity="99" label="Extremo / ecológico: Extremo" opacity="1"/>
            </sld:ColorMap>
          </sld:RasterSymbolizer>
        </sld:Rule>
      </sld:FeatureTypeStyle>
    </sld:UserStyle>
  </UserLayer>
</StyledLayerDescriptor>
