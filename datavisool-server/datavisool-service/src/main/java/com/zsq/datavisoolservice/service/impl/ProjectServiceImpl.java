/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

package com.zsq.datavisoolservice.service.impl;

import com.zsq.datavisoolservice.asset.AssetCatalog;
import com.zsq.datavisoolservice.asset.AssetSource;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.zsq.datavisoolcommon.model.dto.ProjectDependenciesDTO;
import com.zsq.datavisoolservice.config.AppBaseConfig;
import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.global.AppStatusCode;
import com.zsq.datavisoolservice.mapper.ProjectMapper;
import com.zsq.datavisoolservice.model.auth.User;
import com.zsq.datavisoolservice.model.dto.*;
import com.zsq.datavisoolservice.model.po.*;
import com.zsq.datavisoolservice.service.*;
import com.zsq.datavisoolservice.util.AppContextUtil;
import com.zsq.datavisoolservice.util.ImageFileValidator;
import com.zsq.datavisoolservice.util.MultipartFileUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.log4j.Log4j2;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.BeanUtils;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Log4j2
@Service
@RequiredArgsConstructor
public class ProjectServiceImpl implements ProjectService {
    @jakarta.annotation.Resource
    private AssetCatalog assets;


    private static final int MAX_PROJECT_NAME_LENGTH = 50;
    private static final String[] COVER_IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp"};

    private final ProjectMapper projectMapper;
    private final ReleaseDependencyResolver releaseDependencies;
    private final ProjectArchiveCompatHelper projectArchiveCompatHelper;

    @Override
    @Transactional
    public Boolean updateProject(ProjectPO projectPo) {
        if (projectPo == null || projectPo.getId() == null)
            return false;
        if (projectPo.getName() != null)
            validateProjectName(projectPo.getName());
        User user = requireCurrentUser();
        assertProjectParentAllowed(projectPo.getId(), projectPo.getPid(), user);
        ProjectPO update = new ProjectPO();
        update.setName(projectPo.getName());
        update.setDes(projectPo.getDes());
        update.setDataJson(projectPo.getDataJson());
        update.setPid(projectPo.getPid());
        update.setUpdateTime(LocalDateTime.now());
        boolean changed = projectMapper.update(update, accessibleProjectUpdateWrapper(projectPo.getId(), user)) > 0;
        if (changed) assets.sync(AssetSource.PROJECT, projectPo.getId());
        return changed;
    }

    @Override
    public ProjectDTO getProjectData(Long id) {
        User user = AppContextUtil.getCurrentUser();
        if (id == null || user == null)
            return null;
        LambdaQueryWrapper<ProjectPO> queryWrapper = accessibleProjectQueryWrapper(id, user)
                .select(ProjectPO::getDataJson, ProjectPO::getId, ProjectPO::getName, ProjectPO::getUserId);
        ProjectPO projectPO = projectMapper.selectOne(queryWrapper);
        if (projectPO == null)
            return null;
        ProjectDTO projectDTO = new ProjectDTO();
        BeanUtils.copyProperties(projectPO, projectDTO);
        if (user.isAdmin() && !user.getId().equals(projectPO.getUserId()))
            projectDTO.setDataJson(assets.displayContent(AssetSource.PROJECT, id, projectPO.getDataJson()));
        return projectDTO;
    }

    @Override
    @Transactional
    public Long createProject(ProjectPO projectPo) {
        if (projectPo == null)
            return null;
        validateProjectName(projectPo.getName());
        User user = AppContextUtil.getCurrentUser();
        if (user == null)
            return null;
        if (projectPo.getPid() != null) {
            requireAccessibleProject(projectPo.getPid(), user);
        }
        ProjectPO create = new ProjectPO();
        create.setName(projectPo.getName());
        create.setDes(projectPo.getDes());
        create.setDataJson(projectPo.getDataJson());
        create.setPid(projectPo.getPid());
        create.setUserId(user.getId());
        projectMapper.insert(create);
        assets.sync(AssetSource.PROJECT, create.getId());
        return create.getId();
    }

    @Override
    @Transactional
    public Boolean deleteProject(Long id) {
        if (id == null)
            return false;
        User user = requireCurrentUser();
        boolean changed = projectMapper.delete(accessibleProjectQueryWrapper(id, user)) > 0;
        if (changed) assets.sync(AssetSource.PROJECT, id);
        return changed;
    }

    @Override
    @Transactional
    public Long copyProject(Long id) {
        if (id == null)
            return null;
        User user = requireCurrentUser();
        // Keep the source cover alive until the copied project row has committed.
        ProjectPO projectPo = projectMapper.selectOne(accessibleProjectQueryWrapper(id, user).last("FOR SHARE"));
        if (projectPo == null)
            return null;
        projectPo.setId(null);
        projectPo.setUserId(user.getId());
        projectPo.setName(projectPo.getName() + " - 副本");
        projectPo.setCreateTime(null);
        projectPo.setUpdateTime(null);
        projectMapper.insert(projectPo);
        assets.copyProject(id, projectPo.getId());
        return projectPo.getId();
    }

    @Override
    public ProjectDTO getProjectInfo(Long id) {
        if (id == null)
            return null;
        User user = requireCurrentUser();
        ProjectPO po = projectMapper.selectOne(accessibleProjectQueryWrapper(id, user));
        if (po == null)
            return null;
        ProjectDTO dto = new ProjectDTO();
        BeanUtils.copyProperties(po, dto);
        if (user.isAdmin() && !user.getId().equals(po.getUserId())) {
            dto.setDataJson(assets.displayContent(AssetSource.PROJECT, id, po.getDataJson()));
            if (po.getCover() != null) dto.setCover(assets.displayFile(AssetSource.PROJECT, id));
        }
        return dto;
    }

    @Override
    @Transactional
    public String uploadCover(ProjectPO projectPo) {
        if (projectPo == null || projectPo.getId() == null || projectPo.getFile() == null)
            throw new AppException(500, "参数错误");
        User user = requireCurrentUser();
        ProjectPO record = projectMapper.selectOne(accessibleProjectQueryWrapper(projectPo.getId(), user)
                .select(ProjectPO::getId, ProjectPO::getCover).last("FOR UPDATE"));
        if (record == null)
            throw new AppException(AppStatusCode.UNAUTHORIZED);
        MultipartFile file = projectPo.getFile();

        String fileName = MultipartFileUtil.saveFile(file,
                AppBaseConfig.getCoverPath(),
                null,
                AppBaseConfig.AVATAR_MAX_SIZE,
                COVER_IMAGE_TYPES);

        String extension = fileName.substring(fileName.lastIndexOf('.') + 1);
        String format = "jpg".equals(extension) ? "jpeg" : extension;
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_ROLLED_BACK) deleteStoredCoverFile(fileName, record.getId());
            }
        });
        ImageFileValidator.validate(Path.of(AppBaseConfig.getCoverPath(), fileName), Set.of(format), "图片文件无效");

        ProjectPO update = new ProjectPO();
        update.setCover(fileName);
        update.setUpdateTime(LocalDateTime.now());
        if (projectMapper.update(update, accessibleProjectUpdateWrapper(projectPo.getId(), user)) <= 0)
            throw new AppException(AppStatusCode.DATA_EXCEPTION, "封面生成失败！");
        assets.sync(AssetSource.PROJECT, record.getId());
        return String.join(AppBaseConfig.SEPARATOR, AppBaseConfig.COVER_PATH, fileName);
    }

    @Override
    public Page<ProjectDTO> getProjectPageList(PageParamDTO pageParamDTO) {
        if (pageParamDTO == null)
            return new Page<>();
        User user = AppContextUtil.getCurrentUser();
        if (user == null)
            return new Page<>();
        long current = pageParamDTO.getCurrent() == null ? 1 : pageParamDTO.getCurrent();
        long size = pageParamDTO.getSize() == null ? 10 : pageParamDTO.getSize();
        Page<ProjectPO> page = new Page<>(current, size);
        LambdaQueryWrapper<ProjectPO> wrapper = new LambdaQueryWrapper<>();
        wrapper.select(ProjectPO::getId, ProjectPO::getName, ProjectPO::getDes, ProjectPO::getCover,
                ProjectPO::getCreateTime, ProjectPO::getUpdateTime).orderByDesc(ProjectPO::getCreateTime);
        wrapper.eq(ProjectPO::getUserId, user.getId());
        wrapper.isNull(ProjectPO::getPid);
        if (pageParamDTO.getSearchValue() != null)
            wrapper.like(ProjectPO::getName, pageParamDTO.getSearchValue());
        Page<ProjectPO> pageData = projectMapper.selectPage(page, wrapper);
        //补全封面的完整路径
        for (ProjectPO projectPo : pageData.getRecords()) {
            if (projectPo.getCover() != null) {
                projectPo.setCover(String.join("/", AppBaseConfig.COVER_PATH, projectPo.getCover()));
            }
        }
        List<ProjectDTO> dtoList = pageData.getRecords().stream().map(projectPo -> {
            ProjectDTO dto = new ProjectDTO();
            BeanUtils.copyProperties(projectPo, dto);
            return dto;
        }).toList();
        Page<ProjectDTO> dtoPage = new Page<>();
        BeanUtils.copyProperties(pageData, dtoPage);
        dtoPage.setRecords(dtoList);
        return dtoPage;
    }

    @Override
    public List<ProjectDTO> quickSearchTopTen(Long current, Long exclude, String search) {
        User user = AppContextUtil.getCurrentUser();
        if (user == null)
            return new ArrayList<>();
        LambdaQueryWrapper<ProjectPO> queryWrapper = new LambdaQueryWrapper<>();
        queryWrapper.select(ProjectPO::getId, ProjectPO::getName);
        if (search != null)
            queryWrapper.like(ProjectPO::getName, search);
        if (exclude != null)
            queryWrapper.ne(ProjectPO::getId, exclude);
        queryWrapper.eq(ProjectPO::getUserId, user.getId())
                .eq(ProjectPO::getDeleted, 0);
        queryWrapper.last("limit 10");
        List<ProjectPO> projectPOS = projectMapper.selectList(queryWrapper);
        if (current != null && projectPOS.stream().noneMatch(projectPO -> Objects.equals(projectPO.getId(), current))) {
            ProjectPO projectPO = projectMapper.selectOne(accessibleProjectQueryWrapper(current, user));
            if (projectPO != null)
                projectPOS.add(projectPO);
        }
        return projectPOS.stream().map(projectPO -> {
            ProjectDTO projectDTO = new ProjectDTO();
            projectDTO.setId(projectPO.getId());
            projectDTO.setName(projectPO.getName());
            return projectDTO;
        }).collect(Collectors.toList());
    }

    @Override
    public ResponseEntity<StreamingResponseBody> exportProject(ProjectDependencyParamDTO dependency) throws Exception {
        return projectArchiveCompatHelper.exportProject(dependency);
    }

    @Override
    @Transactional
    public Boolean importProject(ProjectImportParamDTO importParam) throws IOException {
        return projectArchiveCompatHelper.importProject(importParam);
    }

    @Override
    public ProjectDependenciesDTO calculateProjectDependency(ProjectDependencyParamDTO dependency) {
        if (dependency == null || dependency.getId() == null)
            return null;

        return releaseDependencies.resolve(dependency);
    }

    @Override
    public List<ProjectDTO> getSubProjectList(Long id) {
        if (id == null)
            return List.of();
        User user = requireCurrentUser();
        requireAccessibleProject(id, user);
        LambdaQueryWrapper<ProjectPO> queryWrapper = new LambdaQueryWrapper<>();
        queryWrapper.select(ProjectPO::getId, ProjectPO::getName, ProjectPO::getDes)
                .eq(ProjectPO::getPid, id)
                .eq(ProjectPO::getDeleted, 0);
        if (!user.isAdmin()) {
            queryWrapper.eq(ProjectPO::getUserId, user.getId());
        }
        return projectMapper.selectList(queryWrapper).stream().map(po -> {
            ProjectDTO projectDTO = new ProjectDTO();
            BeanUtils.copyProperties(po, projectDTO);
            return projectDTO;
        }).toList();
    }

    @Override
    @org.springframework.transaction.annotation.Transactional(rollbackFor = Exception.class)
    public Long createSubProject(ProjectDTO dto) {
        User user = AppContextUtil.getCurrentUser();
        if (dto == null || user == null)
            return -1L;
        if (dto.getPid() != null) {
            requireAccessibleProject(dto.getPid(), user);
        }
        ProjectPO po = new ProjectPO();
        BeanUtils.copyProperties(dto, po);
        po.setId(null);
        po.setCover(null);
        po.setUserId(user.getId());
        projectMapper.insert(po);
        assets.sync(AssetSource.PROJECT, po.getId());
        return po.getId();
    }

    @Override
    @org.springframework.transaction.annotation.Transactional(rollbackFor = Exception.class)
    public Boolean deleteSubProject(Long pid, Long subId) {
        if (pid == null || subId == null)
            return false;
        User user = requireCurrentUser();
        requireAccessibleProject(pid, user);
        LambdaUpdateWrapper<ProjectPO> updateWrapper = new LambdaUpdateWrapper<>();
        updateWrapper.eq(ProjectPO::getId, subId)
                .eq(ProjectPO::getPid, pid);
        if (!user.isAdmin()) {
            updateWrapper.eq(ProjectPO::getUserId, user.getId());
        }
        if (projectMapper.delete(updateWrapper) > 0) assets.sync(AssetSource.PROJECT, subId);
        return true;
    }

    private LambdaQueryWrapper<ProjectPO> accessibleProjectQueryWrapper(Long id, User user) {
        LambdaQueryWrapper<ProjectPO> wrapper = new LambdaQueryWrapper<ProjectPO>()
                .eq(ProjectPO::getId, id)
                .eq(ProjectPO::getDeleted, 0);
        if (!user.isAdmin()) {
            wrapper.eq(ProjectPO::getUserId, user.getId());
        }
        return wrapper;
    }

    private LambdaUpdateWrapper<ProjectPO> accessibleProjectUpdateWrapper(Long id, User user) {
        LambdaUpdateWrapper<ProjectPO> wrapper = new LambdaUpdateWrapper<ProjectPO>()
                .eq(ProjectPO::getId, id)
                .eq(ProjectPO::getDeleted, 0);
        if (!user.isAdmin()) {
            wrapper.eq(ProjectPO::getUserId, user.getId());
        }
        return wrapper;
    }

    private void requireAccessibleProject(Long id, User user) {
        if (id == null)
            throw new AppException(AppStatusCode.INVALID_PARAM);
        Long count = projectMapper.selectCount(accessibleProjectQueryWrapper(id, user));
        if (count == null || count <= 0) {
            throw new AppException(AppStatusCode.UNAUTHORIZED);
        }
    }

    private void assertProjectParentAllowed(Long projectId, Long candidatePid, User user) {
        if (candidatePid == null) {
            return;
        }
        if (Objects.equals(projectId, candidatePid)) {
            throw new AppException(AppStatusCode.INVALID_PARAM, "项目父级不能指向自身");
        }

        Long currentPid = candidatePid;
        Set<Long> visited = new HashSet<>();
        while (currentPid != null) {
            if (!visited.add(currentPid)) {
                throw new AppException(AppStatusCode.INVALID_PARAM, "项目父级结构存在循环");
            }
            if (Objects.equals(projectId, currentPid)) {
                throw new AppException(AppStatusCode.INVALID_PARAM, "项目父级不能指向子项目");
            }

            ProjectPO parent = projectMapper.selectOne(accessibleProjectQueryWrapper(currentPid, user)
                    .select(ProjectPO::getId, ProjectPO::getPid));
            if (parent == null) {
                throw new AppException(AppStatusCode.UNAUTHORIZED);
            }
            currentPid = parent.getPid();
        }
    }

    private User requireCurrentUser() {
        User user = AppContextUtil.getCurrentUser();
        if (user == null) {
            throw new AppException(AppStatusCode.UNAUTHORIZED);
        }
        return user;
    }

    private void deleteStoredCoverFile(String fileName, Long projectId) {
        Path target = resolveStoredFile(AppBaseConfig.getCoverPath(), fileName);
        if (target == null) {
            if (StringUtils.isNotBlank(fileName)) {
                log.warn("Skip unsafe cover deletion, projectId:{}, fileName:{}", projectId, fileName);
            }
            return;
        }
        try {
            if (!Files.deleteIfExists(target)) {
                return;
            }
        } catch (IOException e) {
            log.error("Failed to delete old cover, projectId:{}, fileName:{}", projectId, fileName, e);
        }
    }

    private Path resolveStoredFile(String rootPath, String fileName) {
        if (StringUtils.isBlank(fileName)) {
            return null;
        }
        try {
            Path relative = Path.of(fileName);
            if (relative.isAbsolute()
                    || relative.getNameCount() != 1
                    || fileName.contains("/")
                    || fileName.contains("\\")
                    || ".".equals(fileName)
                    || "..".equals(fileName)) {
                return null;
            }
            Path root = Path.of(rootPath).toAbsolutePath().normalize();
            Path target = root.resolve(relative).normalize();
            return target.startsWith(root) ? target : null;
        } catch (InvalidPathException e) {
            return null;
        }
    }

    private void validateProjectName(String name) {
        if (name == null || name.codePoints().allMatch(codePoint ->
                Character.isWhitespace(codePoint) || Character.isSpaceChar(codePoint) || codePoint == 0xFEFF))
            throw new AppException(AppStatusCode.INVALID_PARAM, "项目名称不能为空");
        if (name.length() > MAX_PROJECT_NAME_LENGTH)
            throw new AppException(AppStatusCode.INVALID_PARAM, "项目名称不能超过50个字符");
    }
}
